const Storage = (() => {
  const KEY = "kb-takip-v1";

  const defaults = () => ({
    holdings: {
      gramAltin: { qty: 0 },
      ceyrekAltin: { qty: 10 },
      hisseler: [
        { sembol: "SARAE", ad: "Şa-Ra Enerji", qty: 0, manuelFiyat: 70, oncekiFiyat: null }
      ]
    },
    todos: [],
    settings: {
      pollMs: 120000
    }
  });

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const parsed = JSON.parse(raw);
      return { ...defaults(), ...parsed };
    } catch (e) {
      return defaults();
    }
  }

  function save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  return { load, save };
})();
