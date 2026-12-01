// Tempel URL Web App Apps Script VIRTUAL OFFICE (hasil Deploy, berakhiran /exec) di bawah ini.
window.APP_CONFIG = {
  API_URL: "PASTE_URL_WEB_APP_DI_SINI",
  // alamat aplikasi Prospek (untuk login) & Finance (tombol pindah aplikasi)
  PROSPEK_URL: "https://my-razara.github.io/dashboard-prospek/",
  FINANCE_URL: "https://my-razara.github.io/dashboard-finance/"
};
if (window.APP_CONFIG.API_URL.indexOf("PASTE_") === 0) window.APP_CONFIG.API_URL = "";
