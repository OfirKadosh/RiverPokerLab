// Draws the project sections and navigation from projects.js.
(() => {
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  };
  const status = (item) => item.status && el('span', { className: `status ${item.status}`, textContent: item.statusText });
  const link = ({ label, url }) => el('a', { className: 'btn', href: url, textContent: label });
  const image = (src, alt) => el('img', { src, alt, loading: 'lazy' });

  const product = (p) => el('article', { className: 'product' }, [
    p.image && el('div', { className: 'shot' }, [image(p.image, `צילום מסך של ${p.name}`)]),
    el('div', { className: 'product-head' }, [el('h3', { textContent: p.name, dir: 'auto' }), status(p)]),
    el('p', { textContent: p.description }),
    p.url && el('a', { className: 'more', href: p.url, textContent: `פתיחת ${p.name}` }),
    p.repo && el('a', { className: 'more', href: p.repo, textContent: 'קוד ב-GitHub' })
  ]);

  const project = (p) => {
    const text = el('div', { className: 'project-text' }, [
      el('div', { className: 'project-head' }, [el('h2', { textContent: p.name, dir: 'auto' }), status(p)]),
      el('p', { className: 'tagline', textContent: p.tagline }),
      p.description && el('p', { textContent: p.description }),
      p.tech && el('ul', { className: 'tech', dir: 'ltr' }, p.tech.map((t) => el('li', { textContent: t }))),
      el('p', { className: 'actions' }, (p.links || []).map(link))
    ]);
    const media = p.images && el('div', { className: 'phones' }, p.images.map((i) => image(i.src, i.alt)));
    const section = el('section', { id: p.id, className: media ? 'project with-phones' : 'project' }, [
      text,
      media,
      p.products && el('div', { className: 'products' }, p.products.map(product))
    ]);
    section.style.setProperty('--project', p.accent);
    return section;
  };

  const projects = window.PROJECTS || [];
  document.getElementById('projects').append(...projects.map(project));
  const nav = document.getElementById('nav');
  nav.prepend(...projects.map((p) => el('a', { href: `#${p.id}`, textContent: p.name, dir: 'auto' })));
})();
