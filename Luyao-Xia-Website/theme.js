(()=>{
 const root=document.documentElement;
 function set(theme){
  root.dataset.theme=theme;
  document.querySelector('meta[name=theme-color]').content=theme==='night'?'#0e0e0e':'#eeeeec';
  const look=document.querySelector('.look'),other=theme==='night'?'Day':'Night';
  if(look){look.title=other+' theme';look.setAttribute('aria-label','Switch to '+other.toLowerCase()+' theme')}
 }
 let start='night';
 try {if(localStorage.getItem('luyao-appearance')==='day')start='day'} catch{}
 const pinned=new URLSearchParams(location.search).get('theme');
 if(pinned==='day'||pinned==='night')start=pinned;
 set(start);
 document.addEventListener('DOMContentLoaded',()=>{
  set(start);
  document.querySelector('.look').onclick=()=>{
    const theme=root.dataset.theme==='night'?'day':'night';
    set(theme);
    if(window===window.top){try{localStorage.setItem('luyao-appearance',theme);if(pinned)history.replaceState(null,'',location.pathname+location.hash)}catch{}}
    document.dispatchEvent(new Event('appearance'))
  };
 });
})();
