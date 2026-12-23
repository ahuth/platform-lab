function box(x,z,y,w,d,h=1) { return {x,z,y,w,d,h} }
function wall(...args) { return {...box(...args),kick:true} }
function runWall(side,from,to,y) {
  return {...wall(side*2.5,(from+to)/2,y+8,1,Math.abs(to-from),11),run:true}
}
function ramp(from,to,y,drop) {
  return {...box(0,(from+to)/2,y-drop/2,7,from-to),slope:drop/(from-to)}
}
function disc(x,z,y,r) { return {x,z,y,r,h:1} }

function platformLab({title, platforms, spawn, startYaw=0, goal, ladder, physics, nextLevel, crystals=[], tip}) {
  const {speed,gravity,jump,impactJump,airSpeed,acceleration,braking,airAcceleration,airDrag} = {
    speed:12, airSpeed:9.5, gravity:30, jump:11, impactJump:16.8,
    acceleration:100, braking:149, airAcceleration:33, airDrag:13, ...physics
  }
  const T = THREE, scene = new T.Scene(), camera = new T.PerspectiveCamera(59,1,.05,500)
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
  const runWalls=platforms.filter(b=>b.run)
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
  const solids=platforms.map(({x,y,z,w,d,h,r,kick,overhead,slope,run,gate})=>{
    const geometry=r?new T.CylinderGeometry(r,r,h,40):new T.BoxGeometry(w,h,d)
    if(gate)block(scene,orange,x,y-h+.12,z,w+.02,.24,d+.02)
    if(slope)geometry.applyMatrix4(new T.Matrix4().makeShear(0,0,0,0,0,slope))
    if(run){
      const face=x-Math.sign(x)*w/2
      for(const height of [1,4])block(scene,0x56e4cf,face,y-height,z,.03,.16,d)
      for(let i=2;i<d;i+=4){
        for(const sign of [-1,1]){
          const stripe=block(scene,0xffffff,face,y-6+sign*.24,z+d/2-i,.04,.14,1)
          stripe.rotation.x=-sign*.55
        }
      }
    }else if(kick){
      // Mark both kick faces with orange bands.
      for(const side of [-1,1]){
        for(let i=.35;i<h;i+=1.25)
          if(w>d)block(scene,orange,x,y-i,z+side*d/2,w,.12,.025)
          else block(scene,orange,x+side*w/2,y-i,z,.025,.12,d)
      }
    }
    const solid=mesh(scene,geometry,run?0x196276:gate||kick?0x42536b:0xa7aaaf,x,y-h/2,z)
    if(overhead)solid.userData={overhead,top:y}
    return solid
  })
  const pads=platforms.filter(b=>b.spring)
  for(const {x,y,z,w,d} of pads){
    block(scene,0xffb320,x,y+.015,z,w,.03,d)
    for(const side of [-1,1]){
      const stripe=block(scene,dark,x+side*.42,y+.04,z,1.1,.025,.22)
      stripe.rotation.y=-side*.55
    }
  }
  const gems=crystals.map(([x,y,z])=>{
    const gem=mesh(scene,new T.OctahedronGeometry(.52),0x913cff,x,y,z)
    gem.scale.y=1.4
    gem.material.emissive.setHex(0x481188)
    mesh(gem,new T.TorusGeometry(.68,.035,6,32),0xf7daff,0,0,0)
    return gem
  })
  let charged=false
  if(ladder){
    const {x,z,bottom,top}=ladder
    for(const side of [-.54,.54])
      block(scene,orange,x+side,(bottom+top)/2+.4,z+.12,.1,top-bottom+.8,.13)
    for(let y=bottom+.35;y<=top;y+=.36) block(scene,dark,x,y,z+.12,1.05,.07,.12)
  }
  const [gx,gy,gz]=goal
  block(scene,dark,gx,gy+1.5,gz,.07,3,.07)
  block(scene,orange,gx+.6,gy+2.65,gz,1.2,.68,.06)
  const {root:hero,animate,clearDust}=createFox(scene)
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
  let steeringAfterKick=false
  let runDirection,transferTime=0,impactTime=0
  let low=false,longJump=false
  let pull,contact,lastKick,kickTime,landingTurn
  function reset(){
    runDirection=transferTime=impactTime=0
    ignoredKeys.clear()
    low=longJump=false
    charged=false
    for(const gem of gems)gem.visible=true
    clearDust()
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
    // Fresh input overrides kick momentum without reattaching to the wall.
    if((kickTime || transferTime) && !contact && /^Key[WASD]$/.test(e.code)){
      steeringAfterKick=true
      runDirection=transferTime=0
    }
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
  // At a ramp seam the feet follow the center point, so the player radius
  // cannot catch on the vertical end face of the adjoining platform.
  const runReach=.42
  const slopes=platforms.filter(b=>b.slope)
  function overlaps(b,r=.24){
    const x=Math.abs(p.x-b.x), z=Math.abs(p.z-b.z)
    if(!b.r && z>b.d/2 && slopes.some(ramp=>
      Math.abs(p.z-ramp.z)<=ramp.d/2 && Math.abs(p.x-ramp.x)<=ramp.w/2 &&
      Math.abs(b.z-ramp.z)===(b.d+ramp.d)/2))return false
    return b.r?Math.hypot(x,z)<b.r+r:
      Math.hypot(Math.max(0,x-b.w/2),Math.max(0,z-b.d/2))<r
  }
  function surface(b){
    return b.slope ? b.y+b.slope*Math.max(-b.d/2,Math.min(b.d/2,p.z-b.z)) : b.y
  }
  // Outward normal of the nearest face, including round pillars.
  function normal(b){
    const x=p.x-b.x,z=p.z-b.z
    if(b.r){
      const length=Math.hypot(x,z)||1
      return {x:x/length,z:z/length}
    }
    return Math.abs(x)-b.w/2>Math.abs(z)-b.d/2 ?
      {x:Math.sign(x),z:0} : {x:0,z:Math.sign(z)}
  }
  function height(){return low ? 1.2 : 1.8}
  function beside(b,reach=runReach){
    return p.y<surface(b) && p.y+height()>surface(b)-b.h && overlaps(b,reach) &&
      (b.r || Math.abs(p.x-b.x)<=b.w/2 || Math.abs(p.z-b.z)<=b.d/2)
  }
  function move(axis,amount){
    p[axis]+=amount
    const wall=platforms.find(b=>p.y+(b.slope ? .08 : 0)<surface(b) && p.y+height()>surface(b)-b.h && overlaps(b))
    if(wall){
      p[axis]-=amount
      if(beside(wall)){
        if(runDirection && amount*runDirection[axis]>0 && wall!==contact){
          impactTime=.4
          runDirection=transferTime=0
        }
        contact=wall
      }
      // Catch a near miss on descent without interrupting a rising jump.
      if(!pull && vy<0 && wall.y-p.y<=.75){
        // Aim just inside the nearest edge, even on wide platforms.
        const inward=(delta,size)=>Math.sign(delta)*Math.max(0,Math.abs(delta)-Math.max(0,size/2-.4))
        const dx=wall.r ? wall.x-p.x : inward(wall.x-p.x,wall.w)
        const dz=wall.r ? wall.z-p.z : inward(wall.z-p.z,wall.d)
        const reach=Math.min(1,.7/Math.hypot(dx,dz))
        low=longJump=false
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
        low=longJump=false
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
    if(contact && !beside(contact)){contact=null; impactTime=0}
    transferTime=Math.max(0,transferTime-dt)
    impactTime=Math.max(0,impactTime-dt)
    if(runDirection && contact && buffer<=0){
      const n=normal(contact)
      if(pressed('KeyS') || s*(runDirection.x*n.z-runDirection.z*n.x)>.5){
        vx+=n.x*3
        vz+=n.z*3
        steeringAfterKick=false
        kickTime=.16
        contact=null
        runDirection=transferTime=0
      }
    }
    if(f<=0 || (!contact && !transferTime))runDirection=0
    const moveYaw=runDirection ? Math.atan2(runDirection.x,-runDirection.z) : yaw
    // Buffer a slightly early jump for the wall straight ahead at a corner.
    const approaching=buffer>0 && runDirection && contact && platforms.some(b=>{
      if(b===contact || !beside(b,.24+15.6*Math.min(.1,buffer)))return false
      const n=normal(b)
      return n.x*runDirection.x+n.z*runDirection.z<-.9
    })
    for(const gem of gems){
      const g=gem.position
      if(!charged && gem.visible && Math.hypot(g.x-p.x,g.y-p.y-.9,g.z-p.z)<1.2){
        gem.visible=false
        charged=true
      }
    }
    const slideHeld=keys.has('ShiftLeft') || keys.has('ShiftRight')
    const moving=Math.hypot(vx,vz)
    const blocked=low && platforms.some(b=>surface(b)>p.y && surface(b)-b.h<p.y+1.8 && overlaps(b))
    low=blocked || (slideHeld && grace>0 && (moving>=6 || (low && (f||s))))
    if(grace>0 && buffer>0 && !blocked){
      const spring=pads.some(b=>Math.abs(p.y-b.y)<.1 && overlaps(b))
      longJump=!spring && low && moving>=6
      low=false
      vy=spring ? 21 : longJump ? 9.5 : jump
      grace=buffer=0
    }else if(contact && !approaching && buffer>0 && grace<=0){
      const n=normal(contact)
      if(!lastKick || n.x*lastKick.x+n.z*lastKick.z<.5){
        longJump=false
        const along=runDirection && !impactTime
        const forward=n.x*Math.sin(moveYaw)-n.z*Math.cos(moveYaw)
        const right=n.x*Math.cos(moveYaw)+n.z*Math.sin(moveYaw)
        if(f*forward<-.001 || (impactTime && f>0))ignoredKeys.add(f>0?'KeyW':'KeyS')
        if(s*right<-.001)ignoredKeys.add(s>0?'KeyD':'KeyA')
        f=pressed('KeyW')-pressed('KeyS')
        s=pressed('KeyD')-pressed('KeyA')
        const push=along ? 7.5 : 10.8
        vx=n.x*push+(along ? runDirection.x*15.6 : 0)
        vz=n.z*push+(along ? runDirection.z*15.6 : 0)
        vy=impactTime ? impactJump : 11.6
        impactTime=buffer=0
        hero.rotation.y=Math.atan2(-vx,-vz)
        lastKick=n
        landingTurn=false
        transferTime=along ? .65 : 0
        steeringAfterKick=false
        kickTime=along ? .48 : .16
        contact=null
      }
    }
    if(charged && buffer>0 && grace<=0 && !contact && !blocked){
      charged=false
      buffer=0
      vy=13.5
    }
    // Jump grace persists briefly after walking off an edge.
    const grounded=vy===0 && grace>0
    // Carry downhill speed across the takeoff and preserve it while steering.
    let targetSpeed=grounded ? speed : airSpeed
    if(low && grounded){
      const slope=slopes.find(b=>overlaps(b) && Math.abs(p.y-surface(b))<.08)
      const grade=slope ? -vz*slope.slope/(moving||1) : 0
      targetSpeed=Math.min(23,Math.max(16,moving+dt*(32*grade-2)))
    }else if(longJump){
      targetSpeed=Math.max(16,moving)
    }
    const scale=targetSpeed/Math.max(1,Math.hypot(f,s))
    const dx=(f*Math.sin(moveYaw)+s*Math.cos(moveYaw))*scale
    const dz=(-f*Math.cos(moveYaw)+s*Math.sin(moveYaw))*scale
    // Carry the kick through the arc while the original key stays held.
    const coasting=ignoredKeys.size && !f && !s
    const carryingKick=kickTime>0 && !steeringAfterKick && !grounded
    const rate=longJump ? (f||s ? 20 : 4) : low ? 34 : carryingKick || coasting ? 5 :
      grounded ? (f||s ? acceleration : braking) : (f||s ? airAcceleration : airDrag)
    const ax=dx-vx, az=dz-vz
    const blend=Math.min(1,rate*dt/(Math.hypot(ax,az)||1))
    vx+=ax*blend
    vz+=az*blend
    // Ground input brakes immediately. Finish the kick facing outward until
    // the fox actually starts moving back toward the wall.
    if(landingTurn && (vx*dx+vz*dz>=0 || !grounded))landingTurn=false
    if(!landingTurn && !carryingKick && (f||s)){
      const turn=Math.atan2(-dx,-dz)-hero.rotation.y
      hero.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*dt*18
    }
    // Project movement onto the surface. Markings only affect rendering.
    if(!grounded && !kickTime && !contact && (f||s)){
      contact=platforms.find(b=>{
        if(!beside(b))return false
        const n=normal(b)
        return vx*n.x+vz*n.z<=.01 && Math.abs(dz*n.x-dx*n.z)>airSpeed*.45
      })
    }
    const face=contact && normal(contact)
    const tangent=face && (dz*face.x-dx*face.z)
    const running=face && !grounded && !impactTime && !pressed('KeyS') &&
      Math.abs(tangent)>airSpeed*.45 && dx*face.x+dz*face.z<=.01
    if(running){
      longJump=false
      const sign=Math.sign(tangent)
      runDirection={x:-face.z*sign,z:face.x*sign}
      vx=runDirection.x*15.6
      vz=runDirection.z*15.6
      hero.rotation.y=Math.atan2(-vx,-vz)
    }else if(contact || grounded || !transferTime){
      runDirection=0
    }
    move('x',vx*dt)
    if(!pull)move('z',vz*dt)
    if(pull)return
    grace-=dt
    buffer-=dt
    const old=p.y
    vy-=gravity*dt
    if(running)vy=Math.max(vy,-1.25)
    else if(contact && grace<=0)vy=Math.max(vy,-2.65)
    p.y+=vy*dt
    for(const b of platforms){
      if(!overlaps(b))continue
      const top=surface(b)
      const follow=grounded && b.slope && Math.abs(old-top)<.08
      if(follow || (old>=top && p.y<=top)){
        if(ignoredKeys.size)landingTurn=true
        runDirection=transferTime=impactTime=0
        longJump=false
        p.y=top
        vy=0
        grace=.1
        ignoredKeys.clear()
        contact=lastKick=null
      }
      if(old+height()<=top-b.h && p.y+height()>top-b.h){p.y=top-b.h-height(); vy=0}
    }
    if(p.y<floor){reset(); return}
    won=Math.hypot(p.x-gx,p.z-gz,p.y-gy)<1
    if(won){
      keys.clear()
      hint.hidden=true
      if(document.pointerLockElement)document.exitPointerLock()
      complete.showModal()
    }
    const sliding=!running && contact && vy<0 && grace<=0
    let wallSide=0, distance=0
    if(contact && (running || sliding)){
      const n=normal(contact)
      const x=p.x-contact.x, z=p.z-contact.z
      distance=contact.r ? Math.hypot(x,z)-contact.r :
        Math.max(Math.abs(x)-contact.w/2,Math.abs(z)-contact.d/2)
      // Face along the wall so the rig can plant the near paw on either side.
      wallSide=running ? Math.sign(tangent) : 1
      if(sliding)hero.rotation.y=Math.atan2(n.z,-n.x)
    }
    animate(dt,Math.hypot(vx,vz)/speed,grace<=0 && !running,false,0,sliding,wallSide,distance,low,longJump)
  }
  const ray=new T.Raycaster(), target=new T.Vector3(), offset=new T.Vector3()
  const hasWalls=platforms.some(b=>b.kick)
  function draw(){
    const support=platforms.filter(b=>surface(b)<=p.y && overlaps(b,.01))
      .sort((a,b)=>surface(b)-surface(a))[0]
    const below=support && surface(support)
    shadow.visible=Number.isFinite(below)
    if(shadow.visible){
      shadow.rotation.x=-Math.PI/2-Math.atan(support.slope||0)
      shadow.position.set(p.x,below+.012,p.z)
      shadow.scale.setScalar(1/(1+.25*(p.y-below)))
    }
    target.copy(p).y+=low ? .55 : 1
    offset.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    ray.set(target,offset)
    // Keep the camera behind the opaque return ledge during the approach.
    const hit=ray.intersectObjects(solids,false).find(({object})=>
      !object.userData.overhead || p.y>=object.userData.top)
    camera.position.copy(target).addScaledVector(offset,hit?Math.max(.12,Math.min(6,hit.distance-.2)):6)
    camera.lookAt(target)
    hero.visible=camera.position.distanceTo(target)>1
    for(const gem of gems)gem.rotation.y=performance.now()*.002
    const message=(document.pointerLockElement?'Esc release':'Click to look')+'　·　WASD move　·　Shift slide　·　Space / RMB jump'+
      (charged?'　·　◆ Air jump ready':tip?'　·　'+tip:runWalls.length?'　·　Run along walls · Jump to kick':hasWalls?'　·　Jump to kick':'　·　Jump while sliding to long jump')+'　·　R reset'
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
