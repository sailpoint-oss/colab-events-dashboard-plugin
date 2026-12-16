/*
Project - Events Dashboard Plugin
Version - 2.0
Author - Shandeep - https://shandeep.dev
*/

(function ($) {
  var edpUrl = SailPoint.CONTEXT_PATH + "/plugins/pluginPage.jsf?pn=EventsDashboardPlugin";
  var edpIconSvg =
    '<svg class="edp-navbar-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="20" height="20" fill="none" role="presentation" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="edp-nav-bars" x1="25" y1="65" x2="95" y2="100" gradientUnits="userSpaceOnUse">' +
          '<stop stop-color="#22C1EE"/>' +
          '<stop offset="0.5" stop-color="#1685F5"/>' +
          '<stop offset="1" stop-color="#7045E8"/>' +
        '</linearGradient>' +
        '<linearGradient id="edp-nav-line" x1="20" y1="25" x2="100" y2="70" gradientUnits="userSpaceOnUse">' +
          '<stop stop-color="#22C1EE"/>' +
          '<stop offset="1" stop-color="#7045E8"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<rect x="17" y="75" width="23" height="30" rx="7" fill="url(#edp-nav-bars)"/>' +
      '<rect x="49" y="57" width="23" height="48" rx="7" fill="url(#edp-nav-bars)"/>' +
      '<rect x="81" y="37" width="23" height="68" rx="7" fill="url(#edp-nav-bars)"/>' +
      '<path d="M18 62 L43 39 L62 45 L99 15" stroke="url(#edp-nav-line)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="18" cy="62" r="6" fill="#22C1EE"/>' +
      '<circle cx="43" cy="39" r="6" fill="#1685F5"/>' +
      '<circle cx="62" cy="45" r="6" fill="#4770ED"/>' +
      '<circle cx="99" cy="15" r="6" fill="#7045E8"/>' +
    '</svg>';

  $(document).ready(function () {
    if ($("#edp-navbar-link").length === 0) {
      $("ul.navbar-right li:first").before(
        '<li id="edp-navbar-link" class="dropdown">' +
          '<a href="' +
          edpUrl +
          '" target="_blank" rel="noopener noreferrer" tabindex="0" role="menuitem" title="Events Dashboard">' +
          edpIconSvg +
          "</a>" +
        "</li>"
      );
    }
  });
})(jQuery);
