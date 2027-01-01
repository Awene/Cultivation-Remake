// 封存只保留经浏览器重绘的静态图和原图像素坐标。圆心与半径不依赖当前屏幕大小。
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const extent=p=>Math.min(p.w,p.h);
const lower=p=>Math.max(1,Math.floor(extent(p)/32));
const upper=p=>Math.floor(extent(p)/2);
export function validatePortrait(p){
  if(p===null)return;
  if(!p||typeof p!=='object'||Object.keys(p).length!==6||
    !['w','h','x','y','r'].every(k=>Number.isSafeInteger(p[k]))||
    extent(p)<16||Math.max(p.w,p.h)>2048||p.r<lower(p)||p.r>upper(p)||
    p.x<p.r||p.x>p.w-p.r||p.y<p.r||p.y>p.h-p.r||
    typeof p.image!=='string'||p.image.length>3000000||
    !/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.image))
    throw Error('立绘或头像范围无效，请重新选择图片。');
}

export function moveCircle(p,x,y,r){
  p.r=clamp(Math.round(r),lower(p),upper(p));
  p.x=clamp(Math.round(x),p.r,p.w-p.r);
  p.y=clamp(Math.round(y),p.r,p.h-p.r);
}

// 同一张图片按圆框缩放，开局页、调整窗和酒馆使用相同的取景。
export function frameAvatar(img,p){
  if(img.getAttribute('src')!==p.image)img.src=p.image;
  Object.assign(img.style,{position:'absolute',width:(50*p.w/p.r)+'%',height:'auto',maxWidth:'none',maxHeight:'none',
    left:'50%',top:'50%',transform:'translate('+(-100*p.x/p.w)+'%,'+(-100*p.y/p.h)+'%)'});
}

async function readPhoto(file){
  if(!/^image\/(jpeg|png|webp)$/i.test(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片。');
  const src=URL.createObjectURL(file);
  const image=new Image();
  try{
    image.src=src;
    await image.decode();
    const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
    const w=Math.round(image.naturalWidth*scale),h=Math.round(image.naturalHeight*scale);
    if(Math.min(w,h)<16)throw Error('图片过窄，请换一张清晰的立绘。');
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,0,0,w,h);
    let data=canvas.toDataURL('image/webp',.93);
    if(!data.startsWith('data:image/webp;')||data.length>3000000)data=canvas.toDataURL('image/jpeg',.82);
    const p={image:data,w,h};
    moveCircle(p,w*.5,h*.22,extent(p)*.2);
    validatePortrait(p);
    return p;
  }finally{URL.revokeObjectURL(src)}
}

export function editPortrait(s,{open,modal,render,toast}){
  const input=document.getElementById('portraitFile');
  const apply=p=>{
    s.portrait=p;
    modal.close();
    render();
    document.querySelector('[data-a="portrait"]')?.focus({preventScroll:true});
  };
  async function choose(){
    const file=input.files[0];
    input.value='';
    if(!file)return;
    const first=!modal.open,old=modal.querySelector('.cropEditor');
    try{
      const p=await readPhoto(file);
      if(!document.querySelector('#book[data-step="3"]')||input.onchange!==choose)return;
      if(first?!modal.open:modal.open&&old?.isConnected)show(p);
    }catch(e){toast(e.name==='EncodingError'?'图片无法读取，请换一张图片。':e.message)}
  }
  input.onchange=choose;
  function show(p){
    open('调整头像','<div class="cropEditor">'+
      '<div class="cropStage"><div class="cropPhoto" role="group" tabindex="0" aria-label="头像位置，用方向键移动，按加减键缩放">'+
      '<img alt="自选立绘" draggable="false"><div class="cropRing"><i></i></div></div></div>'+
      '<div class="cropControls"><div class="cropPreview"><img alt="头像预览"></div>'+
      '<label>圆框大小<input type="range" name="radius" aria-label="圆框大小" min="'+lower(p)+'" max="'+upper(p)+'" value="'+p.r+'"></label>'+
      '<p>拖动圆框对准脸部，拖动金色圆点调整大小。也可以直接点选头像中心。</p>'+
      '<div class="cropLinks"><button type="button" class="reselect">更换图片</button>'+
      (s.portrait?'<button type="button" class="original">恢复默认</button>':'')+'</div></div>'+
      '<div class="pair"><button class="light" data-a="close">取消</button><button class="light acceptCrop">使用形象</button></div></div>','绘');
    modal.dataset.panel='portrait';
    const find=selector=>modal.querySelector(selector);
    const frame=find('.cropPhoto'),ring=find('.cropRing'),slider=find('[name=radius]'),preview=find('.cropPreview img');
    frame.style.setProperty('--aspect',p.w/p.h);
    const img=find('.cropPhoto img');
    img.width=p.w;img.height=p.h;img.src=p.image;
    function sync(x,y,r){
      moveCircle(p,x,y,r);
      slider.value=p.r;
      Object.assign(ring.style,{left:100*p.x/p.w+'%',top:100*p.y/p.h+'%',width:200*p.r/p.w+'%'});
      frameAvatar(preview,p);
    }
    sync(p.x,p.y,p.r);
    let drag;
    function update(e){
      const rect=frame.getBoundingClientRect();
      const x=(e.clientX-rect.x)*p.w/rect.width,y=(e.clientY-rect.y)*p.h/rect.height;
      if(!drag){
        const inside=Math.hypot(x-p.x,y-p.y)<=p.r;
        drag={id:e.pointerId,resize:e.target===ring.firstElementChild,dx:inside?x-p.x:0,dy:inside?y-p.y:0};
      }
      if(drag.resize)sync(p.x,p.y,Math.hypot(x-p.x,y-p.y));
      else sync(x-drag.dx,y-drag.dy,p.r);
    }
    frame.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      frame.setPointerCapture(e.pointerId);
      update(e);
    };
    frame.onpointermove=e=>{if(drag?.id===e.pointerId)update(e)};
    frame.onlostpointercapture=frame.onpointercancel=frame.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null};
    frame.onkeydown=e=>{
      const step=e.shiftKey?10:1;
      const move={ArrowUp:[0,-1,0],ArrowDown:[0,1,0],ArrowLeft:[-1,0,0],ArrowRight:[1,0,0],'+':[0,0,1],'=':[0,0,1],'-':[0,0,-1]}[e.key];
      if(!Array.isArray(move))return;
      e.preventDefault();
      sync(p.x+move[0]*step,p.y+move[1]*step,p.r+move[2]*step);
    };
    slider.oninput=()=>sync(p.x,p.y,Number(slider.value));
    find('.acceptCrop').onclick=()=>apply(p);
    find('.reselect').onclick=()=>input.click();
    if(s.portrait)find('.original').onclick=()=>apply(null);
  }
  if(s.portrait)show({...s.portrait});
  else input.click();
}
