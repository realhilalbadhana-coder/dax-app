/* Continue the chat after an approved form submit.
   The confirm endpoint returns { ok, cont } once the approved submit has actually run. Without this, the turn is over
   and his next message starts the task again. Here the answer is streamed straight into the same chat, and the
   synthetic turn that carries the result is hidden so he does not see a message of his own that he never sent. */
(function () {
  if (window.__daxCont) return; window.__daxCont = 1;
  const of = window.fetch;
  window.fetch = async function (u, o) {
    const r = await of.apply(this, arguments);
    try {
      const url = typeof u === 'string' ? u : (u && u.url) || '';
      if (r && r.ok && /\/api\/akit\/confirm$/.test(url)) {
        const j = await r.clone().json();
        if (j && j.ok && j.cont && typeof window.submit === 'function') {
          const t = 'Continue: ' + j.cont;
          setTimeout(function () {
            try { window.submit(t); } catch (e) {}
            const hide = function () {
              const bs = document.querySelectorAll('.bub');
              for (let i = 0; i < bs.length; i++) {
                if (bs[i].textContent.trim() === t) { const m = bs[i].closest('.m'); if (m) m.style.display = 'none'; }
              }
            };
            hide(); setTimeout(hide, 120); setTimeout(hide, 600);
          }, 60);
        }
      }
    } catch (e) {}
    return r;
  };
})();
