// 水面高度场独立于设备像素比。指针沿线压水，圆波叠加形成尾迹。
// 在固定时间步推进，取水面斜率做折射；静止后停止演算与上传。
export function createWake(){
  const width=224,height=321,length=width*height,step=1/82
  let current,previous,pixels,idle=0,elapsed=0,active=false
  let lastX,lastY,nextX,nextY,stationary=true
  let entryX,entryY,age=1,release=false
  let light,glints
  const field={width,height}
  const rings=[]
  let trail=0
  function crest(x,y,weight){
    if(rings.length>=9)rings.shift()
    rings.push({x:x*2264/(width-1),y:y*3248/(height-1),t:0,weight})
  }
  function begin(){
    current??=new Float32Array(length)
    previous??=new Float32Array(length)
    if(!pixels){pixels=new Uint8ClampedArray(length*4);pixels.fill(128)}
    field.data??=new Uint8Array(pixels.buffer)
    active=true
    elapsed=step
  }
  function disturb(x,y,strength){
    const cx=Math.round(x),cy=Math.round(y)
    for(let j=Math.max(1,cy-6);j<=Math.min(height-2,cy+6);j++){
      for(let i=Math.max(1,cx-6);i<=Math.min(width-2,cx+6);i++){
        const d=((i-x)**2+(j-y)**2)/3.7
        current[j*width+i]-=strength*(1-d)*Math.exp(-d)
      }
    }
  }
  function advance(){
    for(let y=1;y<height-1;y++){
      const end=(y+1)*width-1
      for(let i=y*width+1;i<end;i++){
        const h=current[i]
        const lap=current[i-1]+current[i+1]+current[i-width]+current[i+width]-4*h
        previous[i]=h+.962*(h-previous[i])+.403*lap
      }
    }
    const swap=current
    current=previous;previous=swap
  }
  function clear(){
    if(active){current.fill(0);previous.fill(0)}
    delete field.impact
    active=false;stationary=true
    elapsed=idle=trail=0;age=1;release=false;rings.length=0
  }
  return {
    clear,
    // 波峰正对光源的部分有细亮边。传播速度和下方的离散波方程相同。
    caustics(ctx){
      ctx.save()
      for(const r of rings){
        const radius=6+r.t*82*Math.sqrt(.403)*2264/width
        const strength=r.weight*Math.min(1,r.t/.065)*(1-r.t/1.1)**2
        if(strength<=0)continue
        for(const [offset,color,weight,stroke] of [[6,'#15272c',.35,5],[0,'#ebfcff',.62,3.4],[-3,'#fffdeb',.34,2.1]]){
          ctx.lineWidth=stroke
          ctx.strokeStyle=color
          for(const [a,b,light] of [[-2.91,-.48,.95],[.14,2.19,.73],[2.38,3.2,.24]]){
            ctx.globalAlpha=strength*weight*light
            ctx.beginPath()
            ctx.arc(r.x,r.y,radius+offset,a+r.t*.35,b+r.t*.35)
            ctx.stroke()
          }
        }
      }
      ctx.restore()
    },
    // 禁用 WebGL 时仍可看到水波亮边和背光面。
    paintLight(ctx,field){
      if(!light){
        const canvas=document.createElement('canvas')
        canvas.width=width;canvas.height=height
        light=canvas.getContext('2d')
        glints=light.createImageData(width,height)
      }
      const rgba=glints.data
      for(let k=0;k<field.data.length;k+=4){
        const shade=(128-field.data[k])*.51+(128-field.data[k+1])*.86
        rgba[k]=shade>0?214:6;rgba[k+1]=shade>0?244:29;rgba[k+2]=shade>0?255:34
        rgba[k+3]=Math.abs(shade)*.92
      }
      light.putImageData(glints,0,0)
      ctx.drawImage(light.canvas,0,0,2264,3248)
    },
    leave(){stationary=true},
    strike(x,y,point){
      stationary=true
      this.touch(x,y)
      stationary=true
      disturb(lastX,lastY,9)
      field.impact={x,y,point}
    },
    touch(x,y){
      if(!active)begin()
      nextX=x*(width-1);nextY=y*(height-1)
      if(stationary){
        lastX=nextX;lastY=nextY
        entryX=lastX;entryY=lastY;age=0
        disturb(lastX,lastY,6.8);crest(lastX,lastY,1);trail=0
        stationary=false
      }
      idle=0
    },
    update(dt){
      if(!active)return null
      idle+=dt
      if(idle>2.25){clear();return null}
      for(const r of rings)r.t+=dt
      while(rings[0]?.t>=1.1)rings.shift()
      elapsed+=dt
      if(elapsed<step)return field
      if(!stationary){
        const dx=nextX-lastX,dy=nextY-lastY,distance=Math.hypot(dx,dy)
        const count=Math.ceil(distance/1.65)
        const amount=Math.min(1.2,distance*.59)
        if(distance>1.4)release=true
        trail+=distance
        if(trail>18){crest(nextX,nextY,.44);trail=0}
        for(let i=1;i<=count;i++)disturb(lastX+dx*i/count,lastY+dy*i/count,amount)
        lastX=nextX;lastY=nextY
      }
      // 初触的回波从入水点出发。快速划过后在收笔处再向外推一圈。
      if(release && idle>.074){
        disturb(lastX,lastY,3.25);crest(lastX,lastY,.78);release=false
      }
      while(elapsed>=step){
        if(age<.17 && age+step>=.17){disturb(entryX,entryY,3.7);crest(entryX,entryY,.68)}
        if(age<.33 && age+step>=.33){disturb(entryX,entryY,2.3);crest(entryX,entryY,.46)}
        age+=step;advance();elapsed-=step
      }
      const gain=Math.min(1,(2.25-idle)/.73)*81
      for(let j=1;j<height-1;j++){
        const end=(j+1)*width-1
        for(let i=j*width+1;i<end;i++){
          const x=(current[i+1]-current[i-1])*gain,y=(current[i+width]-current[i-width])*gain
          const k=i*4
          pixels[k]=128+x;pixels[k+1]=128+y
          pixels[k+2]=128+current[i]*gain
          pixels[k+3]=255
        }
      }
      return field
    }
  }
}
