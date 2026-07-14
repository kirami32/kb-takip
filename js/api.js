// Fiyat verisi kaynağı: api.genelpara.com (ücretsiz, key gerektirmez, CORS destekli)
// BIST bireysel hisseleri (örn. SARAE) genelpara'da desteklenmiyor -> manuel fiyat girişi kullanılıyor.
const Api = (() => {
  const BASE = "https://api.genelpara.com/json/";

  async function get(list, sembol) {
    const url = `${BASE}?list=${list}&sembol=${encodeURIComponent(sembol)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Ağ hatası: ${res.status}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error || "Bilinmeyen API hatası");
    return json.data;
  }

  async function fetchGold() {
    const data = await get("altin", "GA,C");
    return {
      gramAltin: data.GA,
      ceyrekAltin: data.C
    };
  }

  return { fetchGold };
})();
