(function () {
  try {
    var root = document.documentElement;
    var saved = localStorage.getItem('schooljudge_theme');
    var theme = saved === 'light' || saved === 'cozy' || saved === 'custom' ? saved : 'dark';
    root.setAttribute('data-theme', theme);

    if (localStorage.getItem('schooljudge_reduced_motion') === 'true') {
      root.setAttribute('data-reduced-motion', 'true');
    }

    if (theme === 'custom') {
      var rawCfg = localStorage.getItem('schooljudge_custom_theme');
      if (rawCfg) {
        var cfg = JSON.parse(rawCfg);
        var hexRe = /^#[0-9a-fA-F]{6}$/;
        if (
          cfg &&
          typeof cfg === 'object' &&
          hexRe.test(cfg.primary || '') &&
          hexRe.test(cfg.bgApp || '') &&
          hexRe.test(cfg.bgSurface || '') &&
          hexRe.test(cfg.textMain || '')
        ) {
          var base = cfg.baseMode === 'light' || cfg.baseMode === 'cozy' ? cfg.baseMode : 'dark';
          var card = cfg.cardStyle === 'flat' || cfg.cardStyle === 'sticker' ? cfg.cardStyle : 'glass';
          var btn = cfg.buttonStyle === 'clay' ? 'clay' : 'flat';
          var bg = cfg.bgPattern === 'dots' || cfg.bgPattern === 'grid' ? cfg.bgPattern : 'solid';
          root.setAttribute('data-custom-base', base);
          root.setAttribute('data-custom-card', card);
          root.setAttribute('data-custom-btn', btn);
          root.setAttribute('data-custom-bg', bg);

          // Apply cached derived CSS vars synchronously (zero FOUC)
          var rawVars = localStorage.getItem('schooljudge_custom_theme_vars');
          if (rawVars) {
            var vars = JSON.parse(rawVars);
            var safeValRe = /^[#a-zA-Z0-9(),.\s%'"_-]+$/;
            if (vars && typeof vars === 'object') {
              var keys = Object.keys(vars);
              for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                var v = vars[k];
                if (k.indexOf('--') === 0 && typeof v === 'string' && safeValRe.test(v)) {
                  root.style.setProperty(k, v);
                }
              }
            }
          } else {
            root.style.setProperty('--bg-app', cfg.bgApp);
            root.style.setProperty('--bg-surface', cfg.bgSurface);
            root.style.setProperty('--bg-card', cfg.bgSurface);
            root.style.setProperty('--primary', cfg.primary);
            root.style.setProperty('--text-main', cfg.textMain);
            root.style.setProperty('--foreground', cfg.textMain);
          }
        } else {
          root.setAttribute('data-theme', 'dark');
        }
      } else {
        root.setAttribute('data-theme', 'dark');
      }
    }
  } catch (e) {
    // Ignore storage read errors in restricted environments
  }
})();
