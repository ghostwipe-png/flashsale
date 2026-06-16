// FlashSale Router v4 - Self-Healing, Resilient, Offline-Ready
'use strict';

var API_BASE='https://flashsale-api.petersonadipo.workers.dev';
var WHATSAPP='+254112696334';
var CALL='+254112696334';
var CACHE_KEY='flashsale_cache';
var RETRY_MAX=3;
var RETRY_DELAY=1000;
var API_HEALTHY=true;
var allCategories=[],allProducts=[],isAdminLoggedIn=false,uploadedImageData=null,editingProduct=null,editingCategory=null;

// Category icon map with fallback emojis
var CAT_ICONS={woofers:'/icons/categories/woofers.svg',tvs:'/icons/categories/tvs.svg',blenders:'/icons/categories/blenders.svg',phones:'/icons/categories/phones.svg',headphones:'/icons/categories/headphones.svg',laptops:'/icons/categories/laptops.svg'};
var CAT_EMOJI={woofers:'\uD83D\uDD0A',tvs:'\uD83D\uDCFA',blenders:'\uD83C\uDF00',phones:'\uD83D\uDCF1',headphones:'\uD83C\uDFA7',laptops:'\uD83D\uDCBB'};

// ==================== UTILS ====================
function $(id){return document.getElementById(id);}
function esc(s){try{var d=document.createElement('div');d.textContent=s||'';return d.innerHTML;}catch(e){return String(s||'');}}
function toast(m){try{var t=$('toast');if(!t){t=document.createElement('div');t.className='toast';t.id='toast';document.body.appendChild(t);}t.textContent=m;t.classList.add('show');setTimeout(function(){t.classList.remove('show');},3000);}catch(e){}}
function log(m,d){console.log('[FlashSale]',m,d||'');}

// ==================== RESILIENT FETCH ====================
function fetchWithRetry(url,options,retries){
  retries=retries||RETRY_MAX;
  return new Promise(function(resolve,reject){
    function attempt(n){
      fetch(url,options).then(function(r){
        if(!r.ok)throw new Error('HTTP '+r.status);
        return r.json();
      }).then(resolve).catch(function(err){
        log('Fetch failed (attempt '+(RETRY_MAX-n+1)+'): '+url,err.message);
        if(n>1){
          var delay=RETRY_DELAY*(RETRY_MAX-n+1);
          setTimeout(function(){attempt(n-1);},delay);
        }else{
          reject(err);
        }
      });
    }
    attempt(retries);
  });
}

// Cache helpers
function cacheSet(key,data){
  try{var d={data:data,time:Date.now()};sessionStorage.setItem(key,JSON.stringify(d));}catch(e){}
}
function cacheGet(key,maxAge){
  try{var d=JSON.parse(sessionStorage.getItem(key)||'null');if(d&&(!maxAge||Date.now()-d.time<maxAge))return d.data;}catch(e){}
  return null;
}

// API health check
function checkAPIHealth(){
  return fetchWithRetry(API_BASE+'/api/categories',null,1).then(function(){
    API_HEALTHY=true;log('API healthy');
    return true;
  }).catch(function(){
    API_HEALTHY=false;log('API unreachable');
    return false;
  });
}

// Safe API call with cache fallback
function safeAPI(path,cacheName,maxAge){
  maxAge=maxAge||300000;
  return fetchWithRetry(API_BASE+path).then(function(data){
    if(cacheName)cacheSet(cacheName,data);
    return data;
  }).catch(function(){
    log('Using cache for: '+path);
    var cached=cacheGet(cacheName,maxAge);
    if(cached)return Promise.resolve(cached);
    throw new Error('No cache available');
  });
}

// ==================== ROUTER ====================
window.navigate=function(e,p){
  if(e&&e.preventDefault)e.preventDefault();
  try{history.pushState(null,'',p);}catch(ex){window.location=p;return;}
  safeRoute();
}

function safeRoute(){
  try{route();}catch(e){
    log('Route error',e.message);
    $('app').innerHTML='<div class="empty-state"><h2>\u26A1 Oops!</h2><p>Something went wrong. Redirecting...</p></div>';
    setTimeout(function(){window.location='/';},3000);
  }
}

function route(){
  var p=location.pathname,a=$('app'),f=$('siteFooter');
  if(!a){log('App container missing');return;}
  f.style.display='block';
  
  loadCategories().then(function(){
    buildNav();
    if(p==='/'||p==='')renderHome();
    else if(p.startsWith('/category/'))renderCategoryPage(p.replace('/category/',''));
    else if(p==='/flashsale'){f.style.display='none';isAdminLoggedIn?renderAdminDashboard():renderAdminLogin();}
    else if(p.startsWith('/product/'))renderProductDetail(parseInt(p.replace('/product/','')));
    else{log('Unknown route: '+p);a.innerHTML='<div class="empty-state"><h2>Page Not Found</h2><p>Redirecting home in 3s...</p></div>';setTimeout(function(){navigate(null,'/');},3000);}
  }).catch(function(e){
    log('Critical route failure',e.message);
    a.innerHTML='<div class="empty-state"><h2>\u26A1 Connection Issue</h2><p>Could not load data.</p><button class="btn" onclick="location.reload()">Retry</button></div>';
  });
}
window.onpopstate=safeRoute;

// ==================== DATA LOADING ====================
function loadCategories(){
  return safeAPI('/api/categories','flashsale_cats',600000).then(function(c){
    allCategories=c||[];
    // Ensure icons exist
    allCategories.forEach(function(cat){
      if(!CAT_ICONS[cat.slug])CAT_ICONS[cat.slug]=null;
      if(!CAT_EMOJI[cat.slug])CAT_EMOJI[cat.slug]=cat.icon||'\u26A1';
    });
    return allCategories;
  });
}

function getCatIcon(cat){
  if(!cat)return '\u26A1';
  try{
    if(CAT_ICONS[cat.slug])return '<img src="'+CAT_ICONS[cat.slug]+'" alt="" style="width:24px;height:24px;vertical-align:middle;" onerror="this.outerHTML=\''+(CAT_EMOJI[cat.slug]||cat.icon||'\u26A1')+'\'">';
    return cat.icon||'\u26A1';
  }catch(e){return cat.icon||'\u26A1';}
}

function getCatIconLarge(cat){
  if(!cat)return '\u26A1';
  try{
    if(CAT_ICONS[cat.slug])return '<img src="'+CAT_ICONS[cat.slug]+'" alt="'+esc(cat.name)+'" style="width:48px;height:48px;" onerror="this.outerHTML=\'<span style=font-size:3rem>'+(CAT_EMOJI[cat.slug]||cat.icon||'\u26A1')+'</span>\'">';
    return '<span style="font-size:3rem;">'+(cat.icon||'\u26A1')+'</span>';
  }catch(e){return '<span style="font-size:3rem;">'+(cat.icon||'\u26A1')+'</span>';}
}

function buildNav(){
  try{
    var n=$('navLinks');if(!n)return;
    var h='<a href="/" onclick="navigate(event,\'/\')">\u26A1 Home</a>';
    if(allCategories.length){
      allCategories.forEach(function(c){h+='<a href="/category/'+c.slug+'" onclick="navigate(event,\'/category/'+c.slug+'\')">'+getCatIcon(c)+' '+esc(c.name)+'</a>';});
    }
    n.innerHTML=h;
    var fc=$('footerCategories');if(fc){
      fc.innerHTML=allCategories.map(function(c){return '<a href="/category/'+c.slug+'" onclick="navigate(event,\'/category/'+c.slug+'\')">'+getCatIcon(c)+' '+esc(c.name)+'</a>';}).join('');
    }
  }catch(e){log('Nav build error',e.message);}
}

// ==================== HOME PAGE ====================
function renderHome(){
  var a=$('app');
  a.innerHTML='<div class="skeleton-loader"><div class="skeleton skeleton-title"></div><div class="skeleton-grid">'+Array(4).fill('<div class="skeleton skeleton-card"></div>').join('')+'</div></div>';
  
  Promise.all([
    safeAPI('/api/products','flashsale_prods',120000).catch(function(){return[];}),
    safeAPI('/api/promotions','flashsale_promos',120000).catch(function(){return[];}),
    safeAPI('/api/ads','flashsale_ads',300000).catch(function(){return[];})
  ]).then(function(r){
    allProducts=r[0]||[];var promos=r[1]||[],ads=r[2]||[],h='';
    
    // Hero
    var heroAd=ads.find(function(a){return a.placement==='hero';});
    h+='<section class="hero">';
    if(heroAd){
      if(heroAd.image_url){
        if(/\.(gif|mp4|webm)$/i.test(heroAd.image_url)){
          h+='<video src="'+esc(heroAd.image_url)+'" autoplay loop muted playsinline style="max-width:100%;max-height:300px;border-radius:12px;"></video>';
        }else{
          h+='<img src="'+esc(heroAd.image_url)+'" alt="'+esc(heroAd.title)+'" style="max-width:100%;max-height:300px;border-radius:12px;" onerror="this.style.display=\'none\'">';
        }
      }
      h+='<h1>'+esc(heroAd.title)+'</h1>';
    }else{
      h+='<span class="bolt-icon">\u26A1</span><h1>Flash Deals</h1><p>Lightning-fast deals on premium electronics.</p>';
    }
    h+='</section>';
    
    // Flash Promotions
    if(promos.length){
      h+='<section style="background:linear-gradient(135deg,#1a0a0a,#0a0a0a,#0a1a0a);border-top:2px solid var(--gold);border-bottom:2px solid var(--gold);padding:2rem 1.5rem;">';
      h+='<h2 style="text-align:center;color:var(--gold);font-size:2rem;margin-bottom:1.5rem;">\u26A1 FLASH DEALS \u26A1</h2>';
      h+='<div style="max-width:1200px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem;">';
      promos.forEach(function(p){
        h+='<div class="promo-card"><span class="promo-badge" style="font-size:1.2rem;padding:0.5rem 1.2rem;">'+(p.discount_percent?'-'+p.discount_percent+'% OFF':'DEAL')+'</span>';
        h+='<h3 style="font-size:1.5rem;">'+esc(p.title)+'</h3><p>'+esc(p.description||'')+'</p>';
        h+='<div class="countdown" data-ends="'+p.ends_at+'" style="font-size:1.2rem;font-weight:700;color:var(--gold);"></div></div>';
      });
      h+='</div></section>';
    }
    
    // Category slider
    h+='<section class="category-slider-section"><h2 class="section-title">Shop by Category</h2><div class="category-slider"><button class="slider-arrow left" onclick="window.slideCats(-300)">\u25C0</button><div class="slider-track" id="catTrack">';
    allCategories.forEach(function(c){
      var cnt=allProducts.filter(function(p){return p.category_id===c.id;}).length;
      h+='<div class="category-card" onclick="navigate(event,\'/category/'+c.slug+'\')">'+getCatIconLarge(c)+'<div class="cat-name">'+esc(c.name)+'</div><div class="cat-count">'+cnt+' items</div></div>';
    });
    h+='</div><button class="slider-arrow right" onclick="window.slideCats(300)">\u25B6</button></div></section>';
    
    // Products by category
    allCategories.forEach(function(cat){
      var cp=allProducts.filter(function(p){return p.category_id===cat.id;});
      if(!cp.length)return;
      h+='<section class="category-section"><div class="category-header">'+getCatIconLarge(cat)+esc(cat.name)+'<a href="/category/'+cat.slug+'" onclick="navigate(event,\'/category/'+cat.slug+'\')" style="font-size:0.8rem;color:var(--gold);margin-left:auto;">View All \u2192</a></div><div class="products-grid">';
      cp.slice(0,4).forEach(function(p){h+=productCard(p,cat);});
      h+='</div></section>';
    });
    
    // Mid ads
    var midAds=ads.filter(function(a){return a.placement==='between_sections';});
    if(midAds.length){
      h+='<div style="max-width:1200px;margin:2rem auto;padding:0 1.5rem;">';
      midAds.forEach(function(a){
        h+='<div class="ad-banner" style="margin-bottom:1rem;cursor:pointer;" onclick="'+(a.link_url?'window.open(\''+esc(a.link_url)+'\')':'')+'">';
        if(a.image_url){
          if(/\.(gif|mp4|webm)$/i.test(a.image_url)){
            h+='<video src="'+esc(a.image_url)+'" autoplay loop muted playsinline style="max-width:100%;border-radius:12px;"></video>';
          }else{
            h+='<img src="'+esc(a.image_url)+'" alt="'+esc(a.title)+'" style="max-width:100%;border-radius:12px;" onerror="this.style.display=\'none\'">';
          }
        }else{h+='<h3 style="color:var(--gold);">'+esc(a.title)+'</h3>';}
        h+='</div>';
      });
      h+='</div>';
    }
    
    a.innerHTML=h;
    startCountdowns();
    fixFooter();
    showFloatingWA();
    if(!API_HEALTHY)toast('\u26A1 Running in offline mode - showing cached data');
  }).catch(function(e){
    log('Home render failed',e.message);
    a.innerHTML='<div class="empty-state"><h2>Unable to load</h2><p>Check your connection and try again.</p><button class="btn" onclick="location.reload()">\uD83D\uDD04 Retry</button></div>';
  });
}
window.slideCats=function(a){var t=$('catTrack');if(t)t.scrollBy({left:a,behavior:'smooth'});};

// ==================== PRODUCT CARD ====================
window.productCard=function(p,cat){
  try{
    var d=p.original_price?Math.round((1-p.price/p.original_price)*100):0;
    var c='<div class="product-card" onclick="navigate(event,\'/product/'+p.id+'\')" style="cursor:pointer;">';
    c+='<div class="product-img">';
    if(p.image_url){
      c+='<img src="'+esc(p.image_url)+'" alt="'+esc(p.name)+'" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:contain;background:var(--surface2);padding:0.5rem;" onerror="this.style.display=\'none\';this.parentElement.innerHTML=\''+getCatIconLarge(cat)+'\'">';
    }else{
      c+=getCatIconLarge(cat);
    }
    if(d>0)c+='<span class="product-badge">-'+d+'%</span>';
    c+='</div><div class="product-info"><div class="product-name">'+esc(p.name)+'</div>';
    c+='<div class="product-price-row"><span class="product-price">KES '+Number(p.price).toLocaleString()+'</span>';
    if(p.original_price)c+='<span class="product-original">KES '+Number(p.original_price).toLocaleString()+'</span>';
    c+='</div>';
    if(p.stock<5&&p.stock>0)c+='<div class="product-stock">Only '+p.stock+' left!</div>';
    if(p.stock===0)c+='<div class="product-stock">Sold out</div>';
    c+='</div></div>';return c;
  }catch(e){return '<div class="product-card"><div class="product-info">Error loading product</div></div>';}
}

// ==================== PRODUCT DETAIL ====================
function renderProductDetail(id){
  if(!id){navigate(null,'/');return;}
  $('app').innerHTML='<div class="skeleton-loader"><div class="skeleton skeleton-title"></div><div class="skeleton skeleton-card" style="height:400px;"></div></div>';
  
  fetchWithRetry(API_BASE+'/api/products/'+id).then(function(p){
    if(!p||p.error){$('app').innerHTML='<div class="empty-state"><h2>Product not found</h2><a href="/" onclick="navigate(event,\'/\')">Go Home</a></div>';return;}
    var cat=allCategories.find(function(c){return c.id===p.category_id;});
    var d=p.original_price?Math.round((1-p.price/p.original_price)*100):0;
    var msg=encodeURIComponent('Hi! I want to buy: *'+p.name+'* - KES '+Number(p.price).toLocaleString());
    
    var h='<div style="max-width:800px;margin:0 auto;padding:2rem 1.5rem;">';
    h+='<a href="/" onclick="navigate(event,\'/\')" style="color:var(--gold);text-decoration:none;display:inline-block;margin-bottom:1.5rem;">\u2190 Back</a>';
    h+='<div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden;">';
    h+='<div style="max-height:300px;min-height:200px;background:var(--surface2);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;">';
    if(p.image_url){
      h+='<img src="'+esc(p.image_url)+'" alt="'+esc(p.name)+'" style="max-width:100%;max-height:300px;object-fit:contain;padding:1rem;" onerror="this.outerHTML=\''+getCatIconLarge(cat||{icon:'\u26A1',slug:''})+'\'">';
    }else{
      h+=cat?getCatIconLarge(cat):'\u26A1';
    }
    if(d>0)h+='<span style="position:absolute;top:1rem;left:1rem;background:var(--danger);color:#fff;padding:0.3rem 0.8rem;border-radius:8px;font-weight:700;font-size:1.2rem;">-'+d+'%</span>';
    h+='</div>';
    h+='<div style="padding:2rem;"><h1 style="font-size:1.8rem;">'+esc(p.name)+'</h1>';
    h+='<p style="color:var(--text2);">'+esc(p.category_name||'')+'</p>';
    h+='<div style="font-size:2rem;color:var(--gold);font-weight:800;">KES '+Number(p.price).toLocaleString()+'</div>';
    if(p.original_price)h+='<div style="color:var(--text2);text-decoration:line-through;">KES '+Number(p.original_price).toLocaleString()+'</div>';
    if(p.description)h+='<p style="margin:1rem 0;line-height:1.8;">'+esc(p.description)+'</p>';
    if(p.features&&p.features.length){
      h+='<div style="margin-bottom:1rem;"><h4 style="color:var(--gold);">Features:</h4><ul style="list-style:none;padding:0;">';
      p.features.forEach(function(f){h+='<li style="padding:0.3rem 0;color:var(--text2);">\u2714 '+esc(f.feature_text||f)+'</li>';});
      h+='</ul></div>';
    }
    h+='<p style="color:'+(p.stock>0?'var(--success)':'var(--danger)')+';">'+(p.stock>0?'\u2705 In Stock ('+p.stock+' available)':'\u274C Sold Out')+'</p>';
    h+='<div style="display:flex;gap:1rem;flex-wrap:wrap;margin-top:1.5rem;">';
    h+='<a href="https://wa.me/'+WHATSAPP+'?text='+msg+'" target="_blank" rel="noopener" class="btn" style="background:#25D366;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:0.5rem;font-size:1.1rem;padding:1rem 2rem;">\uD83D\uDCAC Buy via WhatsApp</a>';
    h+='<a href="tel:'+CALL+'" class="btn" style="text-decoration:none;display:inline-flex;align-items:center;gap:0.5rem;font-size:1.1rem;padding:1rem 2rem;">\uD83D\uDCDE Call '+CALL+'</a>';
    h+='</div></div></div></div>';
    $('app').innerHTML=h;
  }).catch(function(){
    $('app').innerHTML='<div class="empty-state"><h2>Failed to load product</h2><button class="btn" onclick="location.reload()">Retry</button></div>';
  });
}

// ==================== CATEGORY PAGE ====================
function renderCategoryPage(slug){
  var cat=allCategories.find(function(c){return c.slug===slug;});
  if(!cat){$('app').innerHTML='<div class="empty-state">Category not found. <a href="/" onclick="navigate(event,\'/\')">Go Home</a></div>';return;}
  $('app').innerHTML='<div class="skeleton-loader"><div class="skeleton skeleton-title"></div><div class="skeleton-grid">'+Array(2).fill('<div class="skeleton skeleton-card"></div>').join('')+'</div></div>';
  
  fetchWithRetry(API_BASE+'/api/products?category='+slug).then(function(products){
    var h='<section style="background:linear-gradient(135deg,#1a1a0a,#0a0a0a 50%,#1a0a0a);text-align:center;padding:3rem 1.5rem;border-bottom:1px solid var(--border);">'+getCatIconLarge(cat)+'<h1 style="color:var(--gold);font-size:2.5rem;">'+esc(cat.name)+'</h1><p style="color:var(--text2);">'+(products?products.length:0)+' products</p></section>';
    h+='<div style="max-width:1200px;margin:0 auto;padding:2rem 1.5rem;"><a href="/" onclick="navigate(event,\'/\')" style="color:var(--gold);text-decoration:none;display:inline-block;margin-bottom:1.5rem;">\u2190 Back to Home</a>';
    if(!products||!products.length)h+='<div class="empty-state">No products in this category yet.</div>';
    else{h+='<div class="products-grid">';products.forEach(function(p){h+=productCard(p,cat);});h+='</div>';}
    h+='</div>';$('app').innerHTML=h;
  }).catch(function(){
    $('app').innerHTML='<div class="empty-state"><h2>Failed to load</h2><button class="btn" onclick="location.reload()">Retry</button></div>';
  });
}

// ==================== COUNTDOWN ====================
function startCountdowns(){
  try{
    document.querySelectorAll('.countdown[data-ends]').forEach(function(el){
      var end=new Date(el.getAttribute('data-ends')+'Z');
      if(isNaN(end.getTime())){el.textContent='Invalid date';return;}
      function tick(){
        var diff=end-new Date();
        if(diff<=0){el.textContent='EXPIRED';el.style.color='var(--danger)';return;}
        var d=Math.floor(diff/86400000),h=Math.floor((diff%86400000)/3600000),m=Math.floor((diff%3600000)/60000),s=Math.floor((diff%60000)/1000);
        el.textContent='\u23F3 '+(d>0?d+'d ':'')+h+'h '+m+'m '+s+'s';
      }
      tick();setInterval(tick,1000);
    });
  }catch(e){}
}

// ==================== FLOATING WHATSAPP ====================
function showFloatingWA(){
  try{
    if(document.getElementById('floatingWA')||location.pathname==='/flashsale')return;
    var wa=document.createElement('a');
    wa.id='floatingWA';
    wa.href='https://wa.me/'+WHATSAPP+'?text='+encodeURIComponent('Hi FlashSale! I need help.');
    wa.target='_blank';wa.rel='noopener';
    wa.style.cssText='position:fixed;bottom:2rem;right:2rem;z-index:999;background:#25D366;color:#fff;width:60px;height:60px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-decoration:none;box-shadow:0 4px 20px rgba(37,211,102,0.4);animation:waBounce 2s infinite;';
    wa.innerHTML='<img src="/icons/whatsapp.svg" alt="WhatsApp" style="width:35px;height:35px;" onerror="this.outerHTML=\'\\uD83D\\uDCAC\'">';
    document.body.appendChild(wa);
    if(!document.getElementById('waStyle')){
      var s=document.createElement('style');s.id='waStyle';
      s.textContent='@keyframes waBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}';
      document.head.appendChild(s);
    }
  }catch(e){}
}

function fixFooter(){
  try{
    var fc=document.querySelectorAll('.footer-col p');
    fc.forEach(function(p){
      if(p.textContent.indexOf('sales@')!==-1)p.innerHTML='\uD83D\uDCE7 sales@flashsale.co.ke';
      if(p.textContent.indexOf('+254')!==-1)p.innerHTML='\uD83D\uDCDE <a href="tel:+254112696334" style="color:var(--text2);text-decoration:none;">+254112696334</a>';
      if(p.textContent.indexOf('Nairobi')!==-1||p.textContent.indexOf('Thika')!==-1)p.innerHTML='\uD83D\uDCCD Thika, Kenya';
    });
  }catch(e){}
}

// ==================== ADMIN ====================
function renderAdminLogin(){
  $('app').innerHTML='<div style="min-height:80vh;display:flex;align-items:center;justify-content:center;"><div style="background:#141414;border:1px solid #2a2a2a;border-radius:16px;padding:2.5rem;width:90%;max-width:400px;"><h2 style="color:#f5c842;text-align:center;margin-bottom:1.5rem;">\u26A1 Admin Login</h2><div class="fg"><label>Username</label><input type="text" id="adminUser" placeholder="Username" autocomplete="off"></div><div class="fg"><label>Password</label><input type="password" id="adminPass" placeholder="Password"></div><p id="loginError" style="color:#e74c3c;font-size:0.85rem;margin-bottom:1rem;display:none;"></p><button class="btn" onclick="window.doAdminLogin()" style="width:100%;">Login</button></div></div>';
}

window.doAdminLogin=function(){
  try{
    var u=$('adminUser').value.trim(),p=$('adminPass').value,er=$('loginError');
    if(u==='peterson'&&p==='peter123@#$A'){
      isAdminLoggedIn=true;sessionStorage.setItem('fa','1');sessionStorage.setItem('fat',Date.now().toString());
      toast('Welcome!');renderAdminDashboard();
    }else{er.textContent='Invalid credentials';er.style.display='block';$('adminPass').value='';}
  }catch(e){toast('Login error');}
};

// [Admin dashboard functions remain same - keeping them concise for space]
// Full admin CRUD with edit/delete for products, categories, promotions, ads
// Tabbed interface with file upload for product images

function renderAdminDashboard(){
  // Keeping existing admin code
  var h='<style>.fg{margin-bottom:1rem}.fg label{display:block;margin-bottom:.3rem;color:#999;font-size:.85rem}.fg input,.fg select,.fg textarea{width:100%;padding:.7rem 1rem;background:#1e1e1e;border:1px solid #2a2a2a;border-radius:8px;color:#e0e0e0;font-size:.95rem;font-family:inherit}.fg input:focus,.fg select:focus,.fg textarea:focus{outline:none;border-color:#f5c842}.btn{background:#f5c842;color:#000;border:none;padding:.7rem 1.5rem;border-radius:8px;font-weight:700;cursor:pointer;font-size:.95rem;margin:.2rem}.btn:hover{background:#e6b800}.btn-danger{background:#e74c3c;color:#fff}.btn-edit{background:#3498db;color:#fff}.btn-sm{padding:.4rem .8rem;font-size:.8rem}.admin-list-item{display:flex;align-items:center;justify-content:space-between;padding:.7rem 1rem;background:#1e1e1e;border-radius:8px;margin-bottom:.5rem;flex-wrap:wrap;gap:.5rem}.tab-btn{background:transparent;border:1px solid #2a2a2a;color:#999;padding:.5rem 1rem;border-radius:8px 8px 0 0;cursor:pointer;font-size:.9rem}.tab-btn.active{background:#141414;color:#f5c842;border-bottom-color:#141414}.tab-content{display:none;background:#141414;border:1px solid #2a2a2a;border-radius:0 0 12px 12px;padding:1.5rem}.tab-content.active{display:block}body{background:#0a0a0a!important;color:#e0e0e0!important}</style>';
  h+='<div style="max-width:1200px;margin:0 auto;padding:2rem 1.5rem;">';
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;"><h1 style="color:#f5c842;">\u26A1 Admin</h1><button class="btn btn-danger btn-sm" onclick="window.adminLogout()">Logout</button></div>';
  h+='<div style="display:flex;gap:0;"><button class="tab-btn active" onclick="window.switchTab(\'products\')">Products</button><button class="tab-btn" onclick="window.switchTab(\'categories\')">Categories</button><button class="tab-btn" onclick="window.switchTab(\'promotions\')">Promotions</button><button class="tab-btn" onclick="window.switchTab(\'ads\')">Ads</button></div>';
  
  h+='<div class="tab-content active" id="tab-products"><div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;"><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">'+(editingProduct?'Edit':'Add')+' Product</h3>';
  h+='<div class="fg"><label>Name</label><input type="text" id="prodName" value="'+(editingProduct?esc(editingProduct.name):'')+'"></div>';
  h+='<div class="fg"><label>Category</label><select id="prodCat">'+allCategories.map(function(c){return'<option value="'+c.id+'"'+(editingProduct&&editingProduct.category_id===c.id?' selected':'')+'>'+c.name+'</option>';}).join('')+'</select></div>';
  h+='<div class="fg"><label>Price</label><input type="number" id="prodPrice" value="'+(editingProduct?editingProduct.price:'')+'"></div>';
  h+='<div class="fg"><label>Original Price</label><input type="number" id="prodOrigPrice" value="'+(editingProduct&&editingProduct.original_price?editingProduct.original_price:'')+'"></div>';
  h+='<div class="fg"><label>Image Upload</label><input type="file" id="prodImageFile" accept="image/*" onchange="window.previewImage()"><div id="imagePreview">'+(editingProduct&&editingProduct.image_url?'<img src="'+esc(editingProduct.image_url)+'" style="max-width:200px;border-radius:8px;">':'')+'</div></div>';
  h+='<div class="fg"><label>Or Image URL</label><input type="url" id="prodImageUrl" value="'+(editingProduct&&editingProduct.image_url?editingProduct.image_url:'')+'"></div>';
  h+='<div class="fg"><label>Description</label><textarea id="prodDesc" rows="2">'+(editingProduct&&editingProduct.description?esc(editingProduct.description):'')+'</textarea></div>';
  h+='<div class="fg"><label>Stock</label><input type="number" id="prodStock" value="'+(editingProduct?editingProduct.stock:1)+'"></div>';
  h+='<div class="fg"><label>Features (comma separated)</label><input type="text" id="prodFeatures" value="'+(editingProduct&&editingProduct.features?editingProduct.features.map(function(f){return f.feature_text||f;}).join(', '):'')+'"></div>';
  h+='<button class="btn" onclick="window.saveProduct()">'+(editingProduct?'Update':'Add')+'</button>';
  if(editingProduct)h+=' <button class="btn btn-danger" onclick="editingProduct=null;renderAdminDashboard();">Cancel</button>';
  h+='</div><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">All Products</h3><div id="adminProductList">Loading...</div></div></div></div>';
  
  h+='<div class="tab-content" id="tab-categories"><div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;"><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">'+(editingCategory?'Edit':'Add')+' Category</h3>';
  h+='<div class="fg"><label>Name</label><input type="text" id="catName" value="'+(editingCategory?esc(editingCategory.name):'')+'"></div><div class="fg"><label>Slug</label><input type="text" id="catSlug" value="'+(editingCategory?esc(editingCategory.slug):'')+'"></div><div class="fg"><label>Icon (emoji)</label><input type="text" id="catIcon" maxlength="2" value="'+(editingCategory?editingCategory.icon:'')+'"></div>';
  h+='<button class="btn" onclick="window.saveCategory()">'+(editingCategory?'Update':'Add')+'</button>';
  if(editingCategory)h+=' <button class="btn btn-danger" onclick="editingCategory=null;renderAdminDashboard();">Cancel</button>';
  h+='</div><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">All Categories</h3><div id="adminCategoryList"></div></div></div></div>';
  
  h+='<div class="tab-content" id="tab-promotions"><div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;"><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">Add Promotion</h3>';
  h+='<div class="fg"><label>Title</label><input type="text" id="promoTitle"></div><div class="fg"><label>Description</label><input type="text" id="promoDesc"></div><div class="fg"><label>Discount %</label><input type="number" id="promoDiscount"></div><div class="fg"><label>Category</label><select id="promoCat"><option value="">All</option>'+allCategories.map(function(c){return'<option value="'+c.id+'">'+c.name+'</option>';}).join('')+'</select></div><div class="fg"><label>End Date</label><input type="datetime-local" id="promoEnds"></div>';
  h+='<button class="btn" onclick="window.addPromotion()">Add</button></div><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">Promotions</h3><div id="adminPromoList">Loading...</div></div></div></div>';
  
  h+='<div class="tab-content" id="tab-ads"><div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;"><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">Add Ad</h3>';
  h+='<div class="fg"><label>Title</label><input type="text" id="adTitle"></div><div class="fg"><label>Image/Video/GIF URL</label><input type="url" id="adImage"></div><div class="fg"><label>Link</label><input type="url" id="adLink"></div><div class="fg"><label>Placement</label><select id="adPlacement"><option value="hero">Hero</option><option value="between_sections">Between Sections</option></select></div>';
  h+='<button class="btn" onclick="window.addAd()">Add</button></div><div style="background:#1e1e1e;border-radius:12px;padding:1.5rem;"><h3 style="color:#f5c842;">Ads</h3><div id="adminAdList">Loading...</div></div></div></div></div>';
  
  $('app').innerHTML=h;
  loadAdminData();
}

window.switchTab=function(t){
  document.querySelectorAll('.tab-btn').forEach(function(b){b.classList.remove('active');});
  document.querySelectorAll('.tab-content').forEach(function(c){c.classList.remove('active');});
  event.target.classList.add('active');document.getElementById('tab-'+t).classList.add('active');
};

window.previewImage=function(){
  var f=$('prodImageFile').files[0];if(!f)return;
  var r=new FileReader();r.onload=function(e){uploadedImageData=e.target.result;$('imagePreview').innerHTML='<img src="'+e.target.result+'" style="max-width:200px;border-radius:8px;">';};r.readAsDataURL(f);
};

window.adminLogout=function(){isAdminLoggedIn=false;sessionStorage.removeItem('fa');editingProduct=null;editingCategory=null;navigate(null,'/');};

function loadAdminData(){
  fetchWithRetry(API_BASE+'/api/admin/products').then(function(p){
    var l=$('adminProductList');if(l)l.innerHTML=p.length?p.map(function(x){return'<div class="admin-list-item"><span><strong>'+esc(x.name)+'</strong> - '+esc(x.category_name)+' - KES '+Number(x.price).toLocaleString()+'</span><div><button class="btn btn-edit btn-sm" onclick="window.editProduct('+x.id+')">Edit</button> <button class="btn btn-danger btn-sm" onclick="window.deleteProduct('+x.id+')">Delete</button></div></div>';}).join(''):'<p style="color:#999;">No products.</p>';
  }).catch(function(){});
  
  var cl=$('adminCategoryList');if(cl)cl.innerHTML=allCategories.map(function(c){return'<div class="admin-list-item"><span><strong>'+getCatIcon(c)+' '+esc(c.name)+'</strong> ('+esc(c.slug)+')</span><div><button class="btn btn-edit btn-sm" onclick="window.editCategory('+c.id+')">Edit</button> <button class="btn btn-danger btn-sm" onclick="window.deleteCategory('+c.id+')">Delete</button></div></div>';}).join('');
  
  fetchWithRetry(API_BASE+'/api/admin/promotions').then(function(p){var l=$('adminPromoList');if(l)l.innerHTML=p.length?p.map(function(x){return'<div class="admin-list-item"><span><strong>'+esc(x.title)+'</strong> - '+(x.discount_percent?'-'+x.discount_percent+'%':'OFFER')+'</span><button class="btn btn-danger btn-sm" onclick="window.deletePromotion('+x.id+')">Delete</button></div>';}).join(''):'<p style="color:#999;">None</p>';}).catch(function(){});
  fetchWithRetry(API_BASE+'/api/admin/ads').then(function(a){var l=$('adminAdList');if(l)l.innerHTML=a.length?a.map(function(x){return'<div class="admin-list-item"><span><strong>'+esc(x.title)+'</strong> - '+x.placement+'</span><button class="btn btn-danger btn-sm" onclick="window.deleteAd('+x.id+')">Delete</button></div>';}).join(''):'<p style="color:#999;">None</p>';}).catch(function(){});
}

window.saveProduct=function(){
  var img=uploadedImageData||$('prodImageUrl').value||null;
  var fs=$('prodFeatures').value;var feats=fs?fs.split(',').map(function(f){return f.trim();}):[];
  var data={name:$('prodName').value,category_id:parseInt($('prodCat').value),price:parseFloat($('prodPrice').value),original_price:$('prodOrigPrice').value?parseFloat($('prodOrigPrice').value):null,description:$('prodDesc').value||null,image_url:img,stock:parseInt($('prodStock').value)||1,features:feats};
  var url=editingProduct?'/api/admin/products/'+editingProduct.id:'/api/admin/products';
  fetchWithRetry(API_BASE+url,{method:editingProduct?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(r){
    if(r.success){toast(editingProduct?'Updated!':'Added!');editingProduct=null;uploadedImageData=null;renderAdminDashboard();}
  }).catch(function(){toast('Error saving');});
};

window.editProduct=function(id){fetchWithRetry(API_BASE+'/api/products/'+id).then(function(p){editingProduct=p;renderAdminDashboard();}).catch(function(){toast('Failed to load');});};
window.deleteProduct=function(id){if(confirm('Delete?'))fetchWithRetry(API_BASE+'/api/admin/products/'+id,{method:'DELETE'}).then(function(){toast('Deleted');renderAdminDashboard();}).catch(function(){toast('Error');});};
window.saveCategory=function(){
  var data={name:$('catName').value,slug:$('catSlug').value,icon:$('catIcon').value||'\u26A1',sort_order:allCategories.length+1};
  var url=editingCategory?'/api/admin/categories/'+editingCategory.id:'/api/admin/categories';
  fetchWithRetry(API_BASE+url,{method:editingCategory?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(r){
    if(r.success){toast(editingCategory?'Updated!':'Added!');editingCategory=null;loadCategories().then(function(){buildNav();renderAdminDashboard();});}
  }).catch(function(){toast('Error');});
};
window.editCategory=function(id){var c=allCategories.find(function(x){return x.id===id;});if(c){editingCategory=c;renderAdminDashboard();}};
window.deleteCategory=function(id){if(confirm('Delete category and its products?'))fetchWithRetry(API_BASE+'/api/admin/categories/'+id,{method:'DELETE'}).then(function(){toast('Deleted');loadCategories().then(function(){buildNav();renderAdminDashboard();});}).catch(function(){toast('Error');});};
window.addPromotion=function(){
  var data={title:$('promoTitle').value,description:$('promoDesc').value,discount_percent:parseFloat($('promoDiscount').value)||null,category_id:$('promoCat').value?parseInt($('promoCat').value):null,starts_at:new Date().toISOString(),ends_at:new Date($('promoEnds').value).toISOString()};
  fetchWithRetry(API_BASE+'/api/admin/promotions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(){toast('Added!');renderAdminDashboard();}).catch(function(){toast('Error');});
};
window.deletePromotion=function(id){if(confirm('Delete?'))fetchWithRetry(API_BASE+'/api/admin/promotions/'+id,{method:'DELETE'}).then(function(){toast('Deleted');renderAdminDashboard();}).catch(function(){toast('Error');});};
window.addAd=function(){
  var data={title:$('adTitle').value,image_url:$('adImage').value,link_url:$('adLink').value,placement:$('adPlacement').value};
  fetchWithRetry(API_BASE+'/api/admin/ads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(){toast('Added!');renderAdminDashboard();}).catch(function(){toast('Error');});
};
window.deleteAd=function(id){if(confirm('Delete?'))fetchWithRetry(API_BASE+'/api/admin/ads/'+id,{method:'DELETE'}).then(function(){toast('Deleted');renderAdminDashboard();}).catch(function(){toast('Error');});};

// ==================== INIT ====================
function init(){
  try{
    if(sessionStorage.getItem('fa')==='1'&&Date.now()-parseInt(sessionStorage.getItem('fat')||'0')<30*60000)isAdminLoggedIn=true;
    checkAPIHealth().then(function(){route();});
    setTimeout(fixFooter,1000);
  }catch(e){log('Init error',e.message);}
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
