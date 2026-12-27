// Share the same destinations, translations and selected page as the main menu.
export function homePage({element,icon,tr}) {
  const home=byId('home');
  const news=home.querySelector('.feed').closest('section');
  const dates=byId('agenda').closest('section');
  const columns=element('div','','home-columns wrap');
  news.before(columns);
  columns.append(dates,news);
  for (const section of [dates,news]) section.classList.remove('wrap');
  home.append(home.querySelector('.notice'));

  const nav=byId('nav');
  const langButton=byId('langBtn');
  const language=element('button','','menu-language');
  language.type='button';
  language.onclick=()=>{
    langButton.click();
    byId('menuBtn').focus({preventScroll:true});
  };
  nav.prepend(language);
  const dock=element('div','','mobile-dock');
  dock.setAttribute('role','navigation');
  const items=['home','schedule','calendar','news'].map(id=>{
    const target=nav.querySelector('[data-page="'+id+'"]');
    const link=element('a');
    link.href=target.hash;
    dock.append(link);
    return {id,target,link};
  });
  document.querySelector('footer').after(dock);
  function translate() {
    dock.setAttribute('aria-label',tr('Accesos rápidos','Shortcuts'));
    for (const {link,id,target} of items) link.replaceChildren(icon(id),label(target.querySelector('span').dataset.i18n));
    language.replaceChildren(langButton.querySelector('svg').cloneNode(true),tr('Idioma','Language'),
      element('strong',tr('English','Español')));
    language.setAttribute('aria-label',langButton.getAttribute('aria-label'));
  }
  function highlight() {
    for (const {link,target} of items) {
      if (target.hasAttribute('aria-current')) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  langButton.addEventListener('click',translate);
  new MutationObserver(highlight).observe(nav,{subtree:true,attributeFilter:['aria-current']});
  translate();
  highlight();
}
