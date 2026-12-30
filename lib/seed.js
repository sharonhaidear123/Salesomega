// Fictional members and items for the preview and for local development.
(function (root) {
  const seed = (eng, store, world = false) => { // world: members in four countries, for cross-border tests
    const M = (name, country, city, postcode, street) => eng.member({ name, email: name.toLowerCase() + '@example.com', country, city, postcode, street, adult: true });
    const I = (m, title, category, condition, weightKg, [l, w, h], valueInr, description, wants) => eng.addItem(m, { title, category, condition, weightKg, l, w, h, valueInr, description, wants });
    const R = typeof module !== 'undefined' ? require('./rules.js') : root.RULES, pilot = !world && R.city, pin = pilot && R.pins[0];
    let n = 0; const M_ = (name, country, city, postcode, street) => (pilot ? M(name, country, R.city, pin.length === 6 ? pin : pin + String(++n * 7).padStart(3, '0'), street) : M(name, country, city, postcode, street));
    const asha = M_('Asha', 'IN', 'Bengaluru', '560001', '12 Sample Road'), dev = M_('Dev', 'IN', 'Kochi', '682001', '4 Sample Lane'), grace = world ? M_('Grace', 'GB', 'Leeds', 'LS1 4AP', '9 Sample Street') : M_('Grace', 'IN', 'Shillong', '793001', '9 Sample Street'), lukas = world ? M_('Lukas', 'DE', 'Leipzig', '04109', 'Musterweg 3') : M_('Farhan', 'IN', 'Bengaluru', '560034', '3 Sample Marg'), maya = world ? M_('Maya', 'US', 'Austin', '78701', '77 Sample Avenue') : M_('Maya', 'IN', 'Pune', '411001', '77 Sample Avenue');
    const i = [
      I(asha, 'Handloom cotton bedspread', 'clothing', 'new', 1.8, [35, 30, 12], 5400, 'Double-size, block-printed in indigo. Unused, still folded.', 'Camping gear or a good chef\'s knife block'),
      I(asha, 'Bluetooth turntable', 'electronics', 'used', 3.4, [42, 36, 14], 8100, 'Belt drive, new stylus fitted this year. Works perfectly.', 'Acoustic instrument'),
      I(dev, 'Student violin, full size', 'music', 'used', 2.1, [82, 28, 14], 9900, 'With bow, case and a spare set of strings.', 'Record player or speakers'),
      I(dev, 'Cast-iron appam pan', 'home', 'like-new', 2.6, [26, 26, 10], 2250, 'Seasoned, used twice. Comes with lid.', 'Cookbooks'),
      I(grace, 'Penguin paperbacks, set of 24', 'books', 'used', 4.2, [38, 28, 20], 6300, 'Orange spines, 1950s to 1970s. Good reading copies.', 'Handmade textiles'),
      I(grace, 'Two-person hiking tent', 'sports', 'like-new', 2.3, [48, 18, 18], 10800, 'Three-season tent, pitched once in the garden.', 'Bedspread, quilt or rug'),
      I(lukas, 'Torque wrench set', 'tools', 'used', 3.1, [52, 14, 10], 7650, 'Three wrenches, 5 to 210 Nm, last calibrated in spring.', 'Hiking tent'),
      I(lukas, 'Wooden train set', 'toys', 'used', 2.9, [40, 30, 16], 4050, 'Beech track and eleven carriages. Two scuffed wheels.', 'Board games'),
      I(maya, 'Handmade stoneware bowls', 'home', 'new', 3.6, [32, 32, 22], 7200, 'Four nesting bowls, speckled glaze, food safe.', 'Paperbacks or textiles'),
      I(maya, 'Strategy board games, three', 'toys', 'like-new', 3.9, [32, 32, 24], 8550, 'All pieces counted and bagged. English rules.', 'Wooden toys'),
    ];
    eng.propose(asha, { give: [i[1].id], want: [i[2].id] });
    eng.propose(grace, { give: [i[5].id], want: [i[6].id] });
    eng.propose(asha, { give: [i[0].id], want: [i[5].id] });
    if (!world) for (const [m, need, details, category] of [[dev, 'Cookbooks, any cuisine', 'Kerala or South Indian recipes would be ideal.', 'books'], [maya, 'Bedspread or quilt', 'Double size. Used is fine if it is clean.', 'clothing'], [lukas, 'Scientific calculator', 'For engineering exams, in working order.', 'electronics']]) eng.addWant(m, { need, details, category });
    if (!world) eng.propose(lukas, { give: [i[7].id], want: [i[1].id] });
    return { asha, dev, grace, lukas, maya };
  };
  if (typeof module !== 'undefined') module.exports = seed; else root.seed = seed;
})(globalThis);
