(() => {
  const storageKey = 'concord-display';
  const options = {
    palette: ['woodland', 'harbor', 'terracotta'],
    contrast: ['standard', 'high', 'monochrome'],
    textSize: ['standard', 'large', 'extra-large'],
    motion: ['device', 'autoplay', 'reduce'],
  };
  const defaults = { palette: 'woodland', contrast: 'standard', textSize: 'standard', motion: 'device' };
  const settings = { ...defaults };

  function apply() {
    for (const [name, value] of Object.entries(settings)) {
      document.documentElement.dataset[name] = value;
    }
  }

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.theme === 'contrast') settings.contrast = 'high';
    if (saved?.theme === 'monochrome') settings.contrast = 'monochrome';
    for (const name of Object.keys(options)) {
      if (options[name].includes(saved?.[name])) settings[name] = saved[name];
    }
  } catch {
    // Apply defaults if storage is unavailable or the saved value is invalid.
  }
  apply();

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.querySelector('[data-display-settings]');
    if (!form) return;

    const status = document.querySelector('[data-settings-status]');
    const fillForm = () => {
      for (const [name, value] of Object.entries(settings)) form.elements[name].value = value;
    };
    const save = message => {
      apply();
      try {
        localStorage.setItem(storageKey, JSON.stringify(settings));
        status.textContent = message;
      } catch {
        status.textContent = 'Changes apply here. Browser storage is unavailable.';
      }
    };

    fillForm();
    form.hidden = false;
    form.addEventListener('change', event => {
      const { name, value } = event.target;
      if (!options[name]?.includes(value)) return;
      settings[name] = value;
      save('Display settings saved in this browser.');
    });
    form.addEventListener('reset', event => {
      event.preventDefault();
      Object.assign(settings, defaults);
      fillForm();
      save('Default display settings restored.');
    });
  });
})();
