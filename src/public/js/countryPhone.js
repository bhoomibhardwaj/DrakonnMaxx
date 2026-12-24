(function () {
  const countries = [
    ["+1", "United States", "us"],
    ["+1", "Canada", "ca"],
    ["+7", "Russia", "ru"],
    ["+20", "Egypt", "eg"],
    ["+27", "South Africa", "za"],
    ["+30", "Greece", "gr"],
    ["+31", "Netherlands", "nl"],
    ["+32", "Belgium", "be"],
    ["+33", "France", "fr"],
    ["+34", "Spain", "es"],
    ["+36", "Hungary", "hu"],
    ["+39", "Italy", "it"],
    ["+40", "Romania", "ro"],
    ["+41", "Switzerland", "ch"],
    ["+43", "Austria", "at"],
    ["+44", "United Kingdom", "gb"],
    ["+45", "Denmark", "dk"],
    ["+46", "Sweden", "se"],
    ["+47", "Norway", "no"],
    ["+48", "Poland", "pl"],
    ["+49", "Germany", "de"],
    ["+51", "Peru", "pe"],
    ["+52", "Mexico", "mx"],
    ["+53", "Cuba", "cu"],
    ["+54", "Argentina", "ar"],
    ["+55", "Brazil", "br"],
    ["+56", "Chile", "cl"],
    ["+57", "Colombia", "co"],
    ["+58", "Venezuela", "ve"],
    ["+60", "Malaysia", "my"],
    ["+61", "Australia", "au"],
    ["+62", "Indonesia", "id"],
    ["+63", "Philippines", "ph"],
    ["+64", "New Zealand", "nz"],
    ["+65", "Singapore", "sg"],
    ["+66", "Thailand", "th"],
    ["+81", "Japan", "jp"],
    ["+82", "South Korea", "kr"],
    ["+84", "Vietnam", "vn"],
    ["+86", "China", "cn"],
    ["+90", "Turkey", "tr"],
    ["+91", "India", "in"],
    ["+92", "Pakistan", "pk"],
    ["+93", "Afghanistan", "af"],
    ["+94", "Sri Lanka", "lk"],
    ["+95", "Myanmar", "mm"],
    ["+98", "Iran", "ir"],
    ["+211", "South Sudan", "ss"],
    ["+212", "Morocco", "ma"],
    ["+213", "Algeria", "dz"],
    ["+216", "Tunisia", "tn"],
    ["+218", "Libya", "ly"],
    ["+220", "Gambia", "gm"],
    ["+221", "Senegal", "sn"],
    ["+222", "Mauritania", "mr"],
    ["+223", "Mali", "ml"],
    ["+224", "Guinea", "gn"],
    ["+225", "Ivory Coast", "ci"],
    ["+226", "Burkina Faso", "bf"],
    ["+227", "Niger", "ne"],
    ["+228", "Togo", "tg"],
    ["+229", "Benin", "bj"],
    ["+230", "Mauritius", "mu"],
    ["+231", "Liberia", "lr"],
    ["+232", "Sierra Leone", "sl"],
    ["+233", "Ghana", "gh"],
    ["+234", "Nigeria", "ng"],
    ["+235", "Chad", "td"],
    ["+236", "Central African Republic", "cf"],
    ["+237", "Cameroon", "cm"],
    ["+238", "Cape Verde", "cv"],
    ["+239", "Sao Tome and Principe", "st"],
    ["+240", "Equatorial Guinea", "gq"],
    ["+241", "Gabon", "ga"],
    ["+242", "Republic of the Congo", "cg"],
    ["+243", "DR Congo", "cd"],
    ["+244", "Angola", "ao"],
    ["+245", "Guinea-Bissau", "gw"],
    ["+246", "British Indian Ocean Territory", "io"],
    ["+248", "Seychelles", "sc"],
    ["+249", "Sudan", "sd"],
    ["+250", "Rwanda", "rw"],
    ["+251", "Ethiopia", "et"],
    ["+252", "Somalia", "so"],
    ["+253", "Djibouti", "dj"],
    ["+254", "Kenya", "ke"],
    ["+255", "Tanzania", "tz"],
    ["+256", "Uganda", "ug"],
    ["+257", "Burundi", "bi"],
    ["+258", "Mozambique", "mz"],
    ["+260", "Zambia", "zm"],
    ["+261", "Madagascar", "mg"],
    ["+262", "Reunion", "re"],
    ["+263", "Zimbabwe", "zw"],
    ["+264", "Namibia", "na"],
    ["+265", "Malawi", "mw"],
    ["+266", "Lesotho", "ls"],
    ["+267", "Botswana", "bw"],
    ["+268", "Eswatini", "sz"],
    ["+269", "Comoros", "km"],
    ["+290", "Saint Helena", "sh"],
    ["+291", "Eritrea", "er"],
    ["+297", "Aruba", "aw"],
    ["+298", "Faroe Islands", "fo"],
    ["+299", "Greenland", "gl"],
    ["+350", "Gibraltar", "gi"],
    ["+351", "Portugal", "pt"],
    ["+352", "Luxembourg", "lu"],
    ["+353", "Ireland", "ie"],
    ["+354", "Iceland", "is"],
    ["+355", "Albania", "al"],
    ["+356", "Malta", "mt"],
    ["+357", "Cyprus", "cy"],
    ["+358", "Finland", "fi"],
    ["+359", "Bulgaria", "bg"],
    ["+370", "Lithuania", "lt"],
    ["+371", "Latvia", "lv"],
    ["+372", "Estonia", "ee"],
    ["+373", "Moldova", "md"],
    ["+374", "Armenia", "am"],
    ["+375", "Belarus", "by"],
    ["+376", "Andorra", "ad"],
    ["+377", "Monaco", "mc"],
    ["+378", "San Marino", "sm"],
    ["+380", "Ukraine", "ua"],
    ["+381", "Serbia", "rs"],
    ["+382", "Montenegro", "me"],
    ["+383", "Kosovo", "xk"],
    ["+385", "Croatia", "hr"],
    ["+386", "Slovenia", "si"],
    ["+387", "Bosnia and Herzegovina", "ba"],
    ["+389", "North Macedonia", "mk"],
    ["+420", "Czech Republic", "cz"],
    ["+421", "Slovakia", "sk"],
    ["+423", "Liechtenstein", "li"],
    ["+500", "Falkland Islands", "fk"],
    ["+501", "Belize", "bz"],
    ["+502", "Guatemala", "gt"],
    ["+503", "El Salvador", "sv"],
    ["+504", "Honduras", "hn"],
    ["+505", "Nicaragua", "ni"],
    ["+506", "Costa Rica", "cr"],
    ["+507", "Panama", "pa"],
    ["+508", "Saint Pierre and Miquelon", "pm"],
    ["+509", "Haiti", "ht"],
    ["+590", "Guadeloupe", "gp"],
    ["+591", "Bolivia", "bo"],
    ["+592", "Guyana", "gy"],
    ["+593", "Ecuador", "ec"],
    ["+594", "French Guiana", "gf"],
    ["+595", "Paraguay", "py"],
    ["+596", "Martinique", "mq"],
    ["+597", "Suriname", "sr"],
    ["+598", "Uruguay", "uy"],
    ["+599", "Curacao", "cw"],
    ["+670", "Timor-Leste", "tl"],
    ["+672", "Norfolk Island", "nf"],
    ["+673", "Brunei", "bn"],
    ["+674", "Nauru", "nr"],
    ["+675", "Papua New Guinea", "pg"],
    ["+676", "Tonga", "to"],
    ["+677", "Solomon Islands", "sb"],
    ["+678", "Vanuatu", "vu"],
    ["+679", "Fiji", "fj"],
    ["+680", "Palau", "pw"],
    ["+681", "Wallis and Futuna", "wf"],
    ["+682", "Cook Islands", "ck"],
    ["+683", "Niue", "nu"],
    ["+685", "Samoa", "ws"],
    ["+686", "Kiribati", "ki"],
    ["+687", "New Caledonia", "nc"],
    ["+688", "Tuvalu", "tv"],
    ["+689", "French Polynesia", "pf"],
    ["+690", "Tokelau", "tk"],
    ["+691", "Micronesia", "fm"],
    ["+692", "Marshall Islands", "mh"],
    ["+850", "North Korea", "kp"],
    ["+852", "Hong Kong", "hk"],
    ["+853", "Macau", "mo"],
    ["+855", "Cambodia", "kh"],
    ["+856", "Laos", "la"],
    ["+880", "Bangladesh", "bd"],
    ["+886", "Taiwan", "tw"],
    ["+960", "Maldives", "mv"],
    ["+961", "Lebanon", "lb"],
    ["+962", "Jordan", "jo"],
    ["+963", "Syria", "sy"],
    ["+964", "Iraq", "iq"],
    ["+965", "Kuwait", "kw"],
    ["+966", "Saudi Arabia", "sa"],
    ["+967", "Yemen", "ye"],
    ["+968", "Oman", "om"],
    ["+970", "Palestine", "ps"],
    ["+971", "United Arab Emirates", "ae"],
    ["+972", "Israel", "il"],
    ["+973", "Bahrain", "bh"],
    ["+974", "Qatar", "qa"],
    ["+975", "Bhutan", "bt"],
    ["+976", "Mongolia", "mn"],
    ["+977", "Nepal", "np"],
    ["+992", "Tajikistan", "tj"],
    ["+993", "Turkmenistan", "tm"],
    ["+994", "Azerbaijan", "az"],
    ["+995", "Georgia", "ge"],
    ["+996", "Kyrgyzstan", "kg"],
    ["+998", "Uzbekistan", "uz"],
  ];

  function flagUrl(iso) {
    return "/flags/" + String(iso || "us").toLowerCase() + ".svg";
  }

  function ensureStyles() {
    if (document.getElementById("country-phone-styles")) return;

    const style = document.createElement("style");
    style.id = "country-phone-styles";
    style.textContent = `
      .phoneInput__container-input {
        display: flex;
        align-items: center;
        gap: .12rem;
        width: 100%;
      }

      .phoneInput__container {
        width: 100%;
      }

      .country-code-field {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex: 0 0 auto;
        min-width: 72px;
        height: 100%;
        padding: 0 22px 0 9px;
        border-right: 1px solid rgba(255, 255, 255, .28);
        box-sizing: border-box;
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }

      .country-code-field::after {
        content: "";
        position: absolute;
        right: 7px;
        top: 50%;
        width: 0;
        height: 0;
        margin-top: -2px;
        border-left: 4px solid transparent;
        border-right: 4px solid transparent;
        border-top: 5px solid currentColor;
        pointer-events: none;
        opacity: .92;
        transition: transform .18s ease;
      }

      .country-code-field.is-open::after {
        transform: rotate(180deg);
      }

      .country-code-flag {
        display: block;
        width: 22px;
        height: 15px;
        border-radius: 3px;
        object-fit: cover;
        flex: 0 0 22px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, .42), 0 0 0 1px rgba(255, 255, 255, .26);
        pointer-events: none;
      }

      .country-code-label {
        display: block;
        width: auto;
        color: inherit;
        font-size: clamp(13px, .35rem, 15px);
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
        pointer-events: none;
      }

      .country-code-select {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        font-size: 16px;
        pointer-events: none;
        border: none;
        background: transparent;
        outline: none;
        appearance: none;
        -webkit-appearance: none;
      }

      .country-code-select option {
        color: #111;
        background: #fff;
      }

      /* Custom searchable popover mounted on body so glass transforms never clip it */
      .country-flag-popover {
        position: fixed;
        z-index: 99999;
        width: min(320px, calc(100vw - 24px));
        max-height: min(340px, 56vh);
        display: flex;
        flex-direction: column;
        border-radius: 16px;
        background: linear-gradient(160deg, rgba(22, 17, 62, 0.97) 0%, rgba(14, 24, 58, 0.97) 100%);
        backdrop-filter: blur(22px) saturate(180%);
        -webkit-backdrop-filter: blur(22px) saturate(180%);
        border: 1px solid rgba(255, 255, 255, 0.34);
        box-shadow: 0 22px 48px rgba(4, 2, 24, 0.72), 0 0 24px rgba(0, 229, 255, 0.16);
        color: #f8fafc;
        overflow: hidden;
        font-family: 'Roboto', 'Inter', system-ui, -apple-system, sans-serif;
        animation: countryPopoverIn .16s ease-out;
      }

      @keyframes countryPopoverIn {
        from { opacity: 0; transform: translateY(-6px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .country-flag-popover__search-wrap {
        padding: 10px 10px 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        flex: 0 0 auto;
      }

      .country-flag-popover__search {
        width: 100%;
        height: 36px;
        padding: 0 12px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.09);
        color: #ffffff;
        font-size: 14px;
        font-weight: 500;
        outline: none;
        box-sizing: border-box;
      }

      .country-flag-popover__search::placeholder {
        color: rgba(226, 232, 240, 0.68);
      }

      .country-flag-popover__search:focus {
        border-color: #00e5ff;
        box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.24);
      }

      .country-flag-popover__list {
        flex: 1 1 auto;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 6px;
        margin: 0;
        list-style: none;
      }

      .country-flag-popover__item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 10px;
        border-radius: 10px;
        cursor: pointer;
        font-size: 14px;
        line-height: 1.25;
        color: #f1f5f9;
        transition: background .14s ease;
      }

      .country-flag-popover__item:hover,
      .country-flag-popover__item:focus-visible {
        background: linear-gradient(90deg, rgba(0, 229, 255, 0.22), rgba(255, 61, 154, 0.2));
        outline: none;
      }

      .country-flag-popover__item.is-selected {
        background: linear-gradient(90deg, rgba(0, 229, 255, 0.3), rgba(139, 92, 246, 0.34));
        border: 1px solid rgba(126, 249, 255, 0.45);
      }

      .country-flag-popover__flag {
        width: 24px;
        height: 17px;
        border-radius: 3px;
        object-fit: cover;
        flex: 0 0 24px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, .4), 0 0 0 1px rgba(255, 255, 255, .2);
      }

      .country-flag-popover__name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 500;
      }

      .country-flag-popover__code {
        flex: 0 0 auto;
        font-weight: 700;
        color: #ffe066;
        font-size: 13px;
      }

      .country-flag-popover__empty {
        padding: 18px 12px;
        text-align: center;
        color: rgba(226, 232, 240, 0.7);
        font-size: 13px;
      }

      .phoneInput__container-input .dropdown {
        display: none !important;
      }

      .phoneInput__container-input input[name="username"],
      .phoneInput__container-input #username {
        display: block !important;
        flex: 1 1 auto !important;
        width: 100% !important;
        max-width: none !important;
        min-width: 0 !important;
        margin: 0 !important;
        padding: 0 .2rem !important;
        font-size: clamp(14px, .36rem, 16px) !important;
        line-height: 1.3 !important;
        text-align: left !important;
        border: none !important;
        box-sizing: border-box !important;
      }

      .phoneInput__container-input input[name="username"]::placeholder,
      .phoneInput__container-input #username::placeholder {
        text-align: left !important;
        font-size: clamp(13px, .34rem, 15px) !important;
      }
    `;
    document.head.appendChild(style);
  }

  let activePopover = null;

  function closePopover() {
    if (!activePopover) return;
    if (activePopover.el && activePopover.el.parentElement) {
      activePopover.el.parentElement.removeChild(activePopover.el);
    }
    if (activePopover.wrapper) {
      activePopover.wrapper.classList.remove("is-open");
      activePopover.wrapper.setAttribute("aria-expanded", "false");
    }
    document.removeEventListener("pointerdown", activePopover.onDocDown, true);
    document.removeEventListener("keydown", activePopover.onKeyDown, true);
    window.removeEventListener("resize", activePopover.onReposition);
    activePopover = null;
  }

  function positionPopover(popoverEl, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popWidth = Math.min(320, vw - 24);
    popoverEl.style.width = popWidth + "px";

    let left = rect.left;
    if (left + popWidth > vw - 12) {
      left = Math.max(12, vw - popWidth - 12);
    }
    left = Math.max(12, left);
    popoverEl.style.left = left + "px";

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    if (spaceBelow >= 220 || spaceBelow >= spaceAbove) {
      popoverEl.style.top = (rect.bottom + 6) + "px";
      popoverEl.style.bottom = "auto";
      popoverEl.style.maxHeight = Math.max(180, Math.min(340, spaceBelow)) + "px";
    } else {
      popoverEl.style.top = "auto";
      popoverEl.style.bottom = (vh - rect.top + 6) + "px";
      popoverEl.style.maxHeight = Math.max(180, Math.min(340, spaceAbove)) + "px";
    }
  }

  function openPopover(wrapper, select, flagImg, label) {
    if (activePopover && activePopover.wrapper === wrapper) {
      closePopover();
      return;
    }
    closePopover();

    const anchor = wrapper.closest(".phoneInput__container-input") || wrapper;
    const popover = document.createElement("div");
    popover.className = "country-flag-popover";
    popover.setAttribute("role", "listbox");
    popover.setAttribute("aria-label", "Select country code");

    const searchWrap = document.createElement("div");
    searchWrap.className = "country-flag-popover__search-wrap";

    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "country-flag-popover__search";
    searchInput.placeholder = "Search country or code...";
    searchInput.autocomplete = "off";
    searchWrap.appendChild(searchInput);

    const list = document.createElement("ul");
    list.className = "country-flag-popover__list";

    const currentIdx = select.selectedIndex >= 0 ? select.selectedIndex : 0;

    function renderList(filterText) {
      const q = String(filterText || "").trim().toLowerCase();
      list.innerHTML = "";
      let count = 0;

      countries.forEach(function (entry, idx) {
        const code = entry[0];
        const name = entry[1];
        const iso = entry[2];
        if (q && name.toLowerCase().indexOf(q) === -1 && code.toLowerCase().indexOf(q) === -1 && iso.toLowerCase().indexOf(q) === -1) {
          return;
        }
        count += 1;

        const li = document.createElement("li");
        li.className = "country-flag-popover__item" + (idx === currentIdx ? " is-selected" : "");
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", idx === currentIdx ? "true" : "false");
        li.tabIndex = 0;

        const img = document.createElement("img");
        img.className = "country-flag-popover__flag";
        img.src = flagUrl(iso);
        img.alt = "";
        img.loading = "lazy";

        const nameSpan = document.createElement("span");
        nameSpan.className = "country-flag-popover__name";
        nameSpan.textContent = name;

        const codeSpan = document.createElement("span");
        codeSpan.className = "country-flag-popover__code";
        codeSpan.textContent = code;

        li.appendChild(img);
        li.appendChild(nameSpan);
        li.appendChild(codeSpan);

        function choose() {
          select.selectedIndex = idx;
          flagImg.src = flagUrl(iso);
          flagImg.alt = name;
          label.textContent = code;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          closePopover();
        }

        li.addEventListener("click", choose);
        li.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            choose();
          }
        });

        list.appendChild(li);
      });

      if (count === 0) {
        const empty = document.createElement("li");
        empty.className = "country-flag-popover__empty";
        empty.textContent = "No matching country found";
        list.appendChild(empty);
      }
    }

    renderList("");

    searchInput.addEventListener("input", function () {
      renderList(searchInput.value);
    });

    popover.appendChild(searchWrap);
    popover.appendChild(list);
    document.body.appendChild(popover);
    positionPopover(popover, anchor);

    wrapper.classList.add("is-open");
    wrapper.setAttribute("aria-expanded", "true");

    const selectedItem = list.querySelector(".country-flag-popover__item.is-selected");
    if (selectedItem) {
      selectedItem.scrollIntoView({ block: "center" });
    }

    const onDocDown = function (ev) {
      if (popover.contains(ev.target) || wrapper.contains(ev.target)) return;
      closePopover();
    };
    const onKeyDown = function (ev) {
      if (ev.key === "Escape") {
        closePopover();
      }
    };
    const onReposition = function () {
      positionPopover(popover, anchor);
    };

    document.addEventListener("pointerdown", onDocDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onReposition);

    activePopover = {
      el: popover,
      wrapper: wrapper,
      onDocDown: onDocDown,
      onKeyDown: onKeyDown,
      onReposition: onReposition,
    };
  }

  function buildSelectMarkup() {
    return countries
      .map(function (entry) {
        const code = entry[0];
        const name = entry[1];
        const iso = entry[2];
        const selected = code === "+1" && name === "United States" ? " selected" : "";
        return '<option value="' + code + '" data-iso="' + iso + '"' + selected + ">" + code + " " + name + "</option>";
      })
      .join("");
  }

  function syncTrigger(select, flagImg, label) {
    const idx = select.selectedIndex >= 0 ? select.selectedIndex : 0;
    const entry = countries[idx] || countries[0];
    flagImg.src = flagUrl(entry[2]);
    flagImg.alt = entry[1];
    label.textContent = entry[0] || "+1";
  }

  function replaceDropdown(dropdown) {
    if (!dropdown || dropdown.parentElement.querySelector(".country-code-select")) return;

    const wrapper = document.createElement("div");
    wrapper.className = "country-code-field";
    wrapper.setAttribute("role", "button");
    wrapper.setAttribute("tabindex", "0");
    wrapper.setAttribute("aria-haspopup", "listbox");
    wrapper.setAttribute("aria-expanded", "false");
    wrapper.setAttribute("aria-label", "Select country flag and code");

    const flagImg = document.createElement("img");
    flagImg.className = "country-code-flag";

    const label = document.createElement("span");
    label.className = "country-code-label";

    const select = document.createElement("select");
    select.className = "country-code-select";
    select.name = "countryCode";
    select.tabIndex = -1;
    select.setAttribute("aria-label", "Country code");
    select.innerHTML = buildSelectMarkup();
    syncTrigger(select, flagImg, label);

    select.addEventListener("change", function () {
      syncTrigger(select, flagImg, label);
    });

    // Open searchable flag popover instead of native OS dropdown so real flag icons are visible everywhere
    wrapper.addEventListener("click", function () {
      openPopover(wrapper, select, flagImg, label);
    });
    wrapper.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " " || ev.key === "ArrowDown") {
        ev.preventDefault();
        openPopover(wrapper, select, flagImg, label);
      }
    });

    wrapper.appendChild(flagImg);
    wrapper.appendChild(label);
    wrapper.appendChild(select);
    dropdown.parentElement.insertBefore(wrapper, dropdown);
    dropdown.style.display = "none";
  }

  function init() {
    ensureStyles();
    document.querySelectorAll(".phoneInput__container-input .dropdown").forEach(replaceDropdown);
  }

  window.buildInternationalPhone = function (phoneInput) {
    const select = document.querySelector(".phoneInput__container-input .country-code-select");
    const code = (select && select.value) || "+1";
    const countryDigits = code.replace(/\D/g, "");
    const phoneDigits = String(phoneInput || "").replace(/\D/g, "");

    if (!phoneDigits) return "";

    // Respect a full international number typed or pasted into the field, even if
    // the country selector still shows its default country.
    if (phoneDigits.length > 10) {
      const explicitCountry = countries
        .map(function (entry) { return entry[0].replace(/\D/g, ""); })
        .sort(function (first, second) { return second.length - first.length; })
        .find(function (dialCode) {
          return phoneDigits.startsWith(dialCode) && phoneDigits.length - dialCode.length >= 6;
        });
      if (explicitCountry) return phoneDigits;
    }

    if (phoneDigits.startsWith(countryDigits)) return phoneDigits;

    return countryDigits + phoneDigits.replace(/^0+/, "");
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
