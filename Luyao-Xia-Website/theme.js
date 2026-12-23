(()=>{
 const root=document.documentElement;
 function set(theme){
  root.dataset.theme=theme;
  document.querySelector('meta[name=theme-color]').content=theme==='night'?'#080808':'#fafaf8';
  document.querySelectorAll('[data-look]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.look===theme)));
 }
 let start='night';
 try {if(localStorage.getItem('luyao-appearance')==='day')start='day'} catch{}
 const pinned=new URLSearchParams(location.search).get('theme');
 if(pinned==='day'||pinned==='night')start=pinned;
 set(start);
 document.addEventListener('DOMContentLoaded',()=>{
  set(start);
  document.querySelectorAll('[data-look]').forEach(btn=>btn.onclick=()=>{
    set(btn.dataset.look);
    if(window===window.top){try{localStorage.setItem('luyao-appearance',btn.dataset.look);if(pinned)history.replaceState(null,'',location.pathname+location.hash)}catch{}}
    document.dispatchEvent(new Event('appearance'))
  });
 });
})();
