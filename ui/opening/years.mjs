import { icon } from './icons.mjs';

// 实龄与寿命留空随人物工具推演。外观年龄独立，兼容旧试选中的空值。
const defaultLook=18;
const appearanceAge=s=>s.years.look??defaultLook;
export const newYears=()=>({age:null,life:null,look:defaultLook});
export function validateYears({years:y}){
  if(!y||typeof y!=='object'||Array.isArray(y)||Object.keys(y).length!==3||
     !Object.keys(newYears()).every(k=>Object.hasOwn(y,k)))throw Error('年岁记录有误');
  for(const [k,label] of [['age','年龄'],['life','寿命'],['look','外观年龄']]){
    if(y[k]!==null&&(!Number.isSafeInteger(y[k])||y[k]<Number(k==='life')))throw Error(label+'请填写有效的整岁数');
  }
}
export function resolveYears(s,p){
  validateYears(s);
  const y=s.years;
  const age=y.age??p.寿元.年龄, life=y.life??p.寿元.寿命;
  if(age>=life)throw Error('寿命须大于年龄，请在先天根基调整年岁');
  return {age,life,look:appearanceAge(s)};
}
export function applyYears(s,p){
  const v=resolveYears(s,p);
  Object.assign(p.寿元,{年龄:v.age,寿命:v.life,外观年龄:v.look});
  p.修炼进度.修炼进度=0;
}

export function yearsButton(s){
  const look=appearanceAge(s);
  return '<button class="yearsPicker" data-a="years" aria-haspopup="dialog" aria-label="外观年龄 '+look+' 岁，调整年岁与寿命">'+
    '<span>外观年龄</span><b>'+look+' 岁</b>'+icon('select')+'</button>';
}
export function openYears(s,sample,{open,modal,render,realm}){
  const p=sample.p, {年龄,寿命}=p.寿元;
  const rows=[['age','年龄',年龄],['life','寿命',寿命],['look','外观年龄',defaultLook]];
  const row=([k,label,suggest])=>{
    return '<div class="yearLine"><label for="years-'+k+'">'+label+'</label>'+
      '<span class="yearAdvice">'+(k==='look'?'默认 ':'推荐 ')+suggest+' 岁</span>'+
      '<div><input autocomplete="off" id="years-'+k+'" name="'+k+'" type="number" inputmode="numeric"'+
      ' min="'+Number(k==='life')+'" step="1" placeholder="'+suggest+'" value="'+
      (k==='look'?appearanceAge(s):s.years[k]??'')+'"><span>岁</span></div></div>';
  };
  open('年岁与寿命','<form class="yearBook"><div class="yearTitle">'+icon('沙漏')+'<b>'+realm()+'</b><span>不耗点数</span></div>'+
    rows.map(row).join('')+'<output aria-live="polite"></output>'+
    '<p class="note">外观年龄只影响描写，留空恢复为 '+defaultLook+' 岁。年龄和寿命留空随根基推算。</p>'+
    '<div class="pair"><button type="button" class="light" data-reset>'+icon('refresh')+'沿用推荐</button>'+
    '<button type="submit" class="light yearAccept">'+icon('check')+'确定</button></div></form>','岁');
  const f=modal.querySelector('.yearBook'),status=f.querySelector('output');
  function preview(){
    const years=newYears();
    for(const [k] of rows){
      const input=f.elements.namedItem(k);
      if(input.value||input.validity.badInput)years[k]=input.valueAsNumber;
    }
    try{
      const v=resolveYears({...s,years},p);
      status.textContent='外观 '+v.look+' 岁　·　余寿 '+(v.life-v.age)+' 年';
      status.classList.remove('invalid');
      return years;
    }catch(e){
      status.textContent=e.message;
      status.classList.add('invalid');
    }
  }
  f.oninput=preview;
  f.querySelector('[data-reset]').onclick=()=>{
    for(const [k] of rows)f.elements.namedItem(k).value=k==='look'?defaultLook:'';
    preview();
  };
  f.onsubmit=e=>{
    e.preventDefault();
    const years=preview();
    if(!years)return;
    s.years=years;
    modal.close();
    render();
    document.querySelector('[data-a="years"]')?.focus({preventScroll:true});
  };
  preview();
}
