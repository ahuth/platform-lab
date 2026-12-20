function box(x,z,y,w,d,h=1) { return {x,z,y,w,d,h} }
function wall(...args) { return {...box(...args),kick:true} }
function disc(x,z,y,r) { return {x,z,y,r,h:1} }

function platformLab({title, platforms, spawn, startYaw=0, goal, ladder, physics, nextLevel}) {
  const {speed,gravity,jump,acceleration,braking,airAcceleration,airDrag} = {
    speed:9.5, gravity:30, jump:11,
    acceleration:63, braking:94, airAcceleration:33, airDrag:13, ...physics
  }
  const T = THREE, scene = new T.Scene(), camera = new T.PerspectiveCamera(59,1,.05,150)
  const renderer = new T.WebGLRenderer({antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  const canvas = renderer.domElement
  document.body.append(canvas)
  document.body.insertAdjacentHTML('beforeend',
    '<a href="index.html">← Levels　 /　 '+title+'</a><aside></aside>')
  const hint = document.querySelector('aside')
  const complete=document.createElement('dialog')
  complete.setAttribute('aria-labelledby','result')
  complete.innerHTML=`<h2 id="result">Completed!</h2><p></p>
    <div class="actions"><button>Back to Levels</button><button>Replay</button></div>`
  complete.querySelector('p').textContent=title
  const [quit,replay]=complete.querySelectorAll('button')
  quit.onclick=()=>location.href='index.html'
  replay.onclick=()=>{reset(); canvas.requestPointerLock()}
  if(nextLevel){
    const next=document.createElement('button')
    next.textContent='Next Level'
    next.onclick=()=>location.href=nextLevel
    complete.querySelector('.actions').append(next)
  }
  complete.oncancel=e=>e.preventDefault()
  document.body.append(complete)
  function resize(){
    renderer.setSize(innerWidth,innerHeight)
    camera.aspect = innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  onresize = resize
  resize()
  scene.background = new T.Color(0xc9def1)
  scene.fog = new T.Fog(0xc9def1,23,80)
  scene.add(new T.HemisphereLight(0xffffff,0xb6bfd4,1.65))
  const sun = new T.DirectionalLight(0xfff6e5,2)
  sun.position.set(6,10,4)
  scene.add(sun)
  const orange=0xff5919, dark=0x273346
  function mesh(parent,geometry,color,x,y,z){
    const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,flatShading:true}))
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  function block(parent,color,x,y,z,w,h,d){
    return mesh(parent,new T.BoxGeometry(w,h,d),color,x,y,z)
  }
  const solids=platforms.map(({x,y,z,w,d,h,r,kick,overhead})=>{
    const geometry=r?new T.CylinderGeometry(r,r,h,40):new T.BoxGeometry(w,h,d)
    if(kick){
      // Mark both kick faces with orange bands.
      for(const side of [-1,1]){
        for(let i=.35;i<h;i+=1.25)
          block(scene,orange,x+side*w/2,y-i,z,.025,.12,d)
      }
    }
    const solid=mesh(scene,geometry,kick?0x42536b:0xa7aaaf,x,y-h/2,z)
    if(overhead)solid.userData={overhead,top:y}
    return solid
  })
  if(ladder){
    const {x,z,bottom,top}=ladder
    for(const side of [-.54,.54])
      block(scene,orange,x+side,(bottom+top)/2+.4,z+.12,.1,top-bottom+.8,.13)
    for(let y=bottom+.35;y<=top;y+=.36) block(scene,dark,x,y,z+.12,1.05,.07,.12)
  }
  const [gx,gy,gz]=goal
  block(scene,dark,gx,gy+1.5,gz,.07,3,.07)
  block(scene,orange,gx+.6,gy+2.65,gz,1.2,.68,.06)
  const {root:hero,animate}=createFox()
  scene.add(hero)
  const shadow=mesh(scene,new T.CircleGeometry(.43,32),dark,0,0,0)
  shadow.rotation.x=-Math.PI/2
  shadow.material.transparent=true
  shadow.material.opacity=.35
  const p=hero.position, keys=new Set()
  let yaw,pitch,vx,vy,vz,grace,buffer,won,climbing,reattachDelay
  const floor=Math.min(...platforms.map(b=>b.y))-6
  const ignoredKeys=new Set()
  const pressed=code=>keys.has(code) && !ignoredKeys.has(code)
  let pull,contact,lastKick,kickTime,landingTurn
  function reset(){
    ignoredKeys.clear()
    complete.close()
    hint.hidden=false
    contact=lastKick=null
    landingTurn=false
    kickTime=0
    pull=null
    p.set(...spawn)
    yaw=startYaw
    hero.rotation.y=-yaw
    vx=vy=vz=buffer=0
    pitch=.51
    grace=.1
    won=climbing=false
    reattachDelay=0
  }
  reset()
  onkeydown=e=>{
    if(e.repeat)return
    if(e.code==='KeyR') reset()
    if(won)return
    keys.add(e.code)
    if(e.code==='Space'){ e.preventDefault(); buffer=.13 }
  }
  onkeyup=e=>{keys.delete(e.code); ignoredKeys.delete(e.code)}
  onblur=()=>{keys.clear(); ignoredKeys.clear()}
  canvas.onclick=()=>canvas.requestPointerLock()
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onmousedown=e=>{if(e.button===2)buffer=.13}
  onmousemove=e=>{
    if(document.pointerLockElement===canvas){
      yaw+=e.movementX*.0026
      pitch=T.MathUtils.clamp(pitch+e.movementY*.0026,-.95,1.48)
    }
  }
  function overlaps(b,r=.24){
    const x=Math.abs(p.x-b.x), z=Math.abs(p.z-b.z)
    return b.r?Math.hypot(x,z)<b.r+r:
      Math.hypot(Math.max(0,x-b.w/2),Math.max(0,z-b.d/2))<r
  }
  function move(axis,amount){
    p[axis]+=amount
    const wall=platforms.find(b=>p.y<b.y && p.y+1.8>b.y-b.h && overlaps(b))
    if(wall){
      p[axis]-=amount
      if(wall.kick && axis==='x' && Math.abs(p.z-wall.z)<=wall.d/2)
        contact=wall
      // Catch a near miss on descent without interrupting a rising jump.
      if(!pull && vy<0 && wall.y-p.y<=.75){
        // Aim just inside the nearest edge, even on wide platforms.
        const inward=(delta,size)=>Math.sign(delta)*Math.max(0,Math.abs(delta)-Math.max(0,size/2-.4))
        const dx=wall.r ? wall.x-p.x : inward(wall.x-p.x,wall.w)
        const dz=wall.r ? wall.z-p.z : inward(wall.z-p.z,wall.d)
        const reach=Math.min(1,.7/Math.hypot(dx,dz))
        pull={x:p.x,y:p.y,z:p.z,dx:dx*reach,dz:dz*reach,top:wall.y,t:0}
        hero.rotation.y=Math.atan2(-dx,-dz)
        vx=vy=vz=grace=buffer=0
      }
      if(axis==='x')vx=0
      else vz=0
    }
  }
  function step(dt){
    if(won)return
    if(pull){
      const t=pull.t=Math.min(1,pull.t+dt/.28)
      const lift=Math.min(1,t/.6), slide=Math.max(0,(t-.6)/.4)
      p.y=pull.y+(pull.top-pull.y)*lift*(2-lift)
      p.x=pull.x+pull.dx*slide
      p.z=pull.z+pull.dz*slide
      animate(dt,0,false,true,1)
      buffer=0
      if(t===1){ignoredKeys.clear(); contact=lastKick=null; pull=null; grace=.1}
      return
    }
    let f=pressed('KeyW')-pressed('KeyS'), s=pressed('KeyD')-pressed('KeyA')
    const l=ladder
    reattachDelay-=dt
    if(!climbing && l && reattachDelay<=0 && Math.abs(p.x-l.x)<.72){
      const atFace=p.z>=l.z && p.z<l.z+.65 && p.y>=l.bottom-.1 && p.y<l.top
      const atLip=p.y===l.top && Math.abs(p.z-l.z)<.65
      if((atFace && (f>0 || (f<0 && p.y>l.bottom))) || (atLip && f<0)){
        climbing=true
        p.x=l.x
        p.z=l.z+.4
        hero.rotation.y=vx=vy=vz=grace=0
      }
    }
    if(climbing && buffer>0){
      climbing=false
      buffer=0
      vy=jump
      vz=speed
      reattachDelay=.3
    }else if(climbing){
      p.y=Math.max(l.bottom,Math.min(l.top,p.y+4*f*dt))
      if(p.y===l.top || p.y===l.bottom){
        climbing=false
        grace=.1
        if(p.y===l.top)p.z=l.z-.45
      }
      animate(dt,0,false,climbing,f)
      return
    }
    kickTime=Math.max(0,kickTime-dt)
    if(contact && (p.y>=contact.y || p.y+1.8<=contact.y-contact.h ||
       Math.abs(p.z-contact.z)>contact.d/2 || !overlaps(contact,.33)))contact=null
    if(grace>0 && buffer>0){
      vy=jump
      grace=buffer=0
    }else if(contact && buffer>0 && grace<=0){
      const side=Math.sign(p.x-contact.x)
      if(side!==lastKick){
        // Ignore held input into the wall until keyup or landing, even across kicks.
        if(f*Math.sin(yaw)*side<-.001)ignoredKeys.add(f>0?'KeyW':'KeyS')
        if(s*Math.cos(yaw)*side<-.001)ignoredKeys.add(s>0?'KeyD':'KeyA')
        f=pressed('KeyW')-pressed('KeyS')
        s=pressed('KeyD')-pressed('KeyA')
        vx=side*10.8
        vy=11.6
        vz=buffer=0
        hero.rotation.y=-side*Math.PI/2
        lastKick=side
        landingTurn=false
        kickTime=.16
        contact=null
      }
    }
    const scale=speed/Math.max(1,Math.hypot(f,s))
    const dx=(f*Math.sin(yaw)+s*Math.cos(yaw))*scale
    const dz=(-f*Math.cos(yaw)+s*Math.sin(yaw))*scale
    // Jump grace persists briefly after walking off an edge.
    const grounded=vy===0 && grace>0
    // Carry the kick through the arc while the original key stays held.
    const coasting=ignoredKeys.size && !f && !s
    const rate=kickTime>0 || coasting ? 5 :
      grounded ? (f||s ? acceleration : braking) : (f||s ? airAcceleration : airDrag)
    const ax=dx-vx, az=dz-vz
    const blend=Math.min(1,rate*dt/(Math.hypot(ax,az)||1))
    vx+=ax*blend
    vz+=az*blend
    // Ground input brakes immediately. Finish the kick facing outward until
    // the fox actually starts moving back toward the wall.
    if(landingTurn && (vx*dx+vz*dz>=0 || !grounded))landingTurn=false
    if(!landingTurn && !kickTime && (f||s)){
      const turn=Math.atan2(-dx,-dz)-hero.rotation.y
      hero.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*dt*18
    }
    move('x',vx*dt)
    if(!pull)move('z',vz*dt)
    if(pull)return
    grace-=dt
    buffer-=dt
    const old=p.y
    vy-=gravity*dt
    if(contact && grace<=0)vy=Math.max(vy,-2.65)
    p.y+=vy*dt
    for(const b of platforms){
      if(!overlaps(b))continue
      if(old>=b.y && p.y<=b.y){
        if(ignoredKeys.size)landingTurn=true
        p.y=b.y
        vy=0
        grace=.1
        ignoredKeys.clear()
        contact=lastKick=null
      }
      if(old+1.8<=b.y-b.h && p.y+1.8>b.y-b.h){p.y=b.y-b.h-1.8; vy=0}
    }
    if(p.y<floor)reset()
    won=Math.hypot(p.x-gx,p.z-gz,p.y-gy)<1
    if(won){
      keys.clear()
      hint.hidden=true
      if(document.pointerLockElement)document.exitPointerLock()
      complete.showModal()
    }
    const sliding=contact && vy<0 && grace<=0
    if(sliding)hero.rotation.y=Math.sign(p.x-contact.x)*Math.PI/2
    animate(dt,Math.hypot(vx,vz)/speed,grace<=0,false,0,sliding)
  }
  const ray=new T.Raycaster(), target=new T.Vector3(), offset=new T.Vector3()
  const hasWalls=platforms.some(b=>b.kick)
  function draw(){
    const below=Math.max(...platforms.filter(b=>b.y<=p.y && overlaps(b,.01)).map(b=>b.y))
    shadow.visible=Number.isFinite(below)
    if(shadow.visible){
      shadow.position.set(p.x,below+.012,p.z)
      shadow.scale.setScalar(1/(1+.25*(p.y-below)))
    }
    target.copy(p).y+=1
    offset.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    ray.set(target,offset)
    // Keep the camera behind the opaque return ledge during the approach.
    const hit=ray.intersectObjects(solids,false).find(({object})=>
      !object.userData.overhead || p.y>=object.userData.top)
    camera.position.copy(target).addScaledVector(offset,hit?Math.max(.12,Math.min(6,hit.distance-.2)):6)
    camera.lookAt(target)
    hero.visible=camera.position.distanceTo(target)>1
    const message=(document.pointerLockElement?'Esc release':'Click to look')+'　·　WASD move　·　Space / RMB jump'+
      (hasWalls?'　·　Jump again on striped walls to kick off':'')+'　·　R reset'
    if(hint.textContent!==message)hint.textContent=message
    renderer.render(scene,camera)
  }
  let last=performance.now(), elapsed=0
  renderer.setAnimationLoop(now=>{
    elapsed+=Math.min(.1,(now-last)/1000)
    last=now
    while(elapsed>=1/120){step(1/120);elapsed-=1/120}
    draw()
  })
}
