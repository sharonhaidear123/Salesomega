"""Quantum Monte Carlo (amplitude estimation) on IBEF sector forecasts.

Model: sector size in 2030 = base * exp(T*ln(1+g) + sigma*sqrt(T)*Z), Z ~ N(0,1)
  g      growth rate implied by the IBEF base and target figures
  sigma  ASSUMED annual uncertainty around that path; IBEF publishes none

For each sector two quantities are estimated:
  p    = P(2030 size >= HURDLE * base)
  mean = E[2030 size]
Each is encoded as the amplitude of one ancilla qubit over a 6-qubit register
holding the normal distribution, then read out with maximum-likelihood amplitude
estimation (Suzuki et al., 2020). Circuits run on Qiskit Aer: a SIMULATED quantum
computer. The quadratic gain is in oracle calls, not in wall-clock time here.

Usage: python simulate.py [--out ../public/quantum.js]
"""
import argparse, json, math, pathlib
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
import numpy as np
from qiskit import QuantumCircuit, transpile
from qiskit.circuit.library import StatePreparation, UCRYGate
from qiskit_aer import AerSimulator
from scipy.stats import norm

N, YEAR, HURDLE, TRUNC = 6, 2030, 1.5, 4.0
SIGMAS, SHOTS, POWERS = [0.05, 0.10, 0.20], 256, [0, 1, 2, 4, 8, 16]
QUERIES = sum(SHOTS * (2 * m + 1) for m in POWERS)
SEED = 20261230
sim = AerSimulator(seed_simulator=SEED)
rng = np.random.default_rng(SEED)

edges = np.linspace(-TRUNC, TRUNC, 2**N + 1)
probs = np.diff(norm.cdf(edges)); probs /= probs.sum()


def oracle(payoff):
    """A|0> = sum_i sqrt(p_i)|i>(sqrt(1-f_i)|0> + sqrt(f_i)|1>)"""
    qc = QuantumCircuit(N + 1)
    qc.append(StatePreparation(np.sqrt(probs)), range(N))
    qc.append(UCRYGate([2 * math.asin(math.sqrt(f)) for f in payoff]), [N, *range(N)])
    return qc


def circuits(payoff):
    A = oracle(payoff)
    Q = QuantumCircuit(N + 1)
    Q.z(N)                                   # reflect about "good" states
    Q.compose(A.inverse(), inplace=True)
    Q.x(range(N + 1)); Q.h(N); Q.mcx(list(range(N)), N); Q.h(N); Q.x(range(N + 1))
    Q.compose(A, inplace=True)               # reflect about A|0> (global phase dropped)
    At, Qt = (transpile(c, sim, basis_gates=["rz", "sx", "x", "cx"], optimization_level=1) for c in (A, Q))
    out = []
    for m in POWERS:
        qc = QuantumCircuit(N + 1, 1)
        qc.compose(At, inplace=True)
        for _ in range(m):
            qc.compose(Qt, inplace=True)
        qc.measure(N, 0)
        out.append(qc)
    return out


def mle(hits, powers=POWERS, shots=SHOTS):
    t = np.linspace(1e-6, math.pi / 2 - 1e-6, 40001)
    ll = np.zeros_like(t)
    for h, m in zip(hits, powers):
        s = np.clip(np.sin((2 * m + 1) * t) ** 2, 1e-12, 1 - 1e-12)
        ll += h * np.log(s) + (shots - h) * np.log(1 - s)
    return math.sin(t[ll.argmax()]) ** 2


def quantum_estimate(payoff):
    qcs = circuits(payoff)
    res = sim.run(qcs, shots=SHOTS).result()
    hits = [res.get_counts(i).get("1", 0) for i in range(len(qcs))]
    return mle(hits), qcs[-1].depth()


def bin_mean_exp(s):
    """E[exp(s Z) | Z in bin], exact."""
    return math.exp(s * s / 2) * np.diff(norm.cdf(edges - s)) / np.diff(norm.cdf(edges))


def run_sector(sec, sigma):
    years = sec["targetYear"] - sec["baseYear"]
    g = (sec["target"] / sec["base"]) ** (1 / years) - 1
    T = YEAR - sec["baseYear"]
    med, s = sec["base"] * (1 + g) ** T, sigma * math.sqrt(T)
    # p: fraction of each bin above the hurdle
    z = (math.log(HURDLE * sec["base"]) - math.log(med)) / s
    cdf = norm.cdf(edges)
    f_p = np.clip((cdf[1:] - np.maximum(cdf[:-1], norm.cdf(z))) / np.diff(cdf), 0, 1)
    vals = med * bin_mean_exp(s)
    q_p, depth = quantum_estimate(f_p)
    q_m, _ = quantum_estimate(vals / vals.max())
    draws = med * np.exp(s * rng.standard_normal(QUERIES))   # same number of oracle calls
    return dict(name=sec["name"], growth=g, median=med,
                p=dict(quantum=q_p, classical=float((draws >= HURDLE * sec["base"]).mean()), exact=float(norm.sf(z))),
                mean=dict(quantum=q_m * vals.max(), classical=float(draws.mean()), exact=med * math.exp(s * s / 2)),
                low=med * math.exp(-1.6449 * s), high=med * math.exp(1.6449 * s), depth=depth)


def run_job(i, sec, sigma):
    global rng
    rng = np.random.default_rng([SEED, i])
    sim.set_options(seed_simulator=SEED + i, max_parallel_threads=1)
    return run_sector(sec, sigma)


def scaling(a=0.3, trials=400):
    """RMS error against oracle calls. Uses the ideal measurement law sin^2((2m+1)theta),
    which selftest() checks against the real circuits."""
    th, rows = math.asin(math.sqrt(a)), []
    for k in range(1, 7):
        pw = [0] + [2**j for j in range(k)]
        q = sum(SHOTS * (2 * m + 1) for m in pw)
        est = [mle([rng.binomial(SHOTS, math.sin((2 * m + 1) * th) ** 2) for m in pw], pw) for _ in range(trials)]
        rows.append(dict(calls=q, quantum=float(np.sqrt(np.mean((np.array(est) - a) ** 2))), classical=math.sqrt(a * (1 - a) / q)))
    return rows


def selftest():
    f = np.linspace(0.05, 0.6, 2**N)
    th = math.asin(math.sqrt(float(probs @ f)))
    for m, qc in zip(POWERS, circuits(f)):
        got = sim.run(qc, shots=200000).result().get_counts().get("1", 0) / 200000
        assert abs(got - math.sin((2 * m + 1) * th) ** 2) < 0.006, (m, got)


if __name__ == "__main__":
    here = pathlib.Path(__file__).parent
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default=here / "../public/quantum.js")
    out = pathlib.Path(ap.parse_args().out)
    data = json.loads((here / "ibef.json").read_text())
    selftest(); print("circuit self-test passed")
    jobs = [(s, sg) for sg in SIGMAS for s in data["sectors"]]
    with ProcessPoolExecutor(mp_context=get_context("spawn")) as ex:  # fork would deadlock Aer's threads
        done = list(ex.map(run_job, range(len(jobs)), *zip(*jobs)))
    n, runs = len(data["sectors"]), {}
    for k, sg in enumerate(SIGMAS):
        runs[f"{sg:.2f}"] = done[k * n:(k + 1) * n]
        for r in runs[f"{sg:.2f}"]:
            print(f"{sg:.2f} {r['name']:26} g={r['growth']:.3f} P q/c/e {r['p']['quantum']:.4f} {r['p']['classical']:.4f} {r['p']['exact']:.4f}  E {r['mean']['quantum']:.1f} {r['mean']['classical']:.1f} {r['mean']['exact']:.1f}")
    result = dict(meta=dict(qubits=N + 1, callsPerEstimate=QUERIES, hurdle=HURDLE, year=YEAR, depth=max(r["depth"] for v in runs.values() for r in v)),
                  source=data, runs=runs, scaling=scaling())
    for r in result["scaling"]: print(r)
    result = json.loads(json.dumps(result), parse_float=lambda x: float(f"{float(x):.5g}"))
    out.write_text("globalThis.QUANTUM=" + json.dumps(result, separators=(",", ":")) + ";\n")
