// Local origin at the paws, facing -Z. All dimensions are in level units.
function createFox(scene) {
  const T = THREE
  const ginger = 0xea591c, honey = 0xff8734, cream = 0xffefd1
  const cocoa = 0x40232a, ink = 0x201923, teal = 0x008e93
  const sphere = new T.SphereGeometry(1, 24, 16)
  const materials = new Map()
  function add(parent, obj, x, y, z) {
    obj.position.set(x,y,z)
    parent.add(obj)
    return obj
  }
  function part(parent, geometry, color, x, y, z) {
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color}))
    return add(parent,new T.Mesh(geometry,materials.get(color)),x,y,z)
  }
  function oval(parent,color,x,y,z,w,h,d) {
    const item = part(parent,sphere,color,x,y,z)
    item.scale.set(w,h,d)
    return item
  }
  // Build tapered shapes from elliptical rings [height, width, depth, sideways offset].
  function rings(parent,color,profile) {
    const vertices = [], indices = [], n = 24
    profile.forEach(([y,w,d,x=0],i)=>{
      for(let j=0;j<n;j++){
        const a = j*2*Math.PI/n
        vertices.push(x+w*Math.cos(a),y,d*Math.sin(a))
        if(i){
          const u=(i-1)*n+j, v=(i-1)*n+(j+1)%n
          indices.push(u,u+n,v,v,u+n,v+n)
        }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return part(parent,g,color,0,0,0)
  }

  const root = new T.Group()
  const body = add(root,new T.Group(),0,.46,0)
  oval(body,ginger,0,.23,0,.285,.38,.24)
  oval(body,cream,0,.23,-.115,.22,.32,.16)
  const head = add(body,new T.Group(),0,.82,0)
  oval(head,ginger,0,0,0,.465,.393,.39)
  const limbs = []
  for(const s of [-1,1]){
    const ear = add(head,new T.Group(),s*.286,.18,0)
    ear.rotation.z=-s*.24
    rings(ear,ginger,[[0,.184,.125],[.15,.155,.105],[.32,.081,.06]])
    rings(ear,cocoa,[[.319,.082,.061],[.425,.027,.024],[.438,0,0]])
    oval(ear,0xffab89,0,.16,-.067,.103,.177,.049).rotation.x=.24
    oval(head,cream,s*.196,-.132,-.216,.255,.152,.137).rotation.z=s*.23
    const eye = add(head,new T.Group(),s*.177,.031,-.353)
    oval(eye,ink,0,0,0,.052,.077,.032)
    oval(eye,0xffffff,-.012,.027,-.027,.016,.019,.009)
    oval(head,cream,s*.203,.148,-.313,.048,.022,.018).rotation.z=-s*.24
    oval(head,0xff9879,s*.273,-.072,-.352,.048,.022,.012)
    const leg = add(body,new T.Group(),s*.136,.025,0)
    oval(leg,ginger,0,-.125,0,.123,.187,.133)
    oval(leg,cocoa,0,-.304,0,.107,.147,.11)
    oval(leg,cocoa,0,-.39,-.044,.12,.095,.166)
    const arm = add(body,new T.Group(),s*.274,.38,0)
    oval(arm,ginger,0,-.122,0,.091,.177,.103)
    oval(arm,cocoa,0,-.301,0,.087,.119,.096)
    limbs.push({arm,leg,eye,s})
  }
  oval(head,cream,0,-.135,-.349,.181,.136,.159)
  oval(head,cocoa,0,-.164,-.494,.044,.022,.012)
  oval(head,ink,0,-.09,-.495,.073,.047,.046)
  oval(body,teal,0,.495,0,.347,.109,.304)
  oval(body,0x13b6ae,0,.539,0,.343,.071,.304).rotation.z=.09
  oval(body,teal,-.185,.342,.225,.092,.214,.052).rotation.z=-.43
  const tail = add(body,new T.Group(),0,.095,.165)
  rings(tail,ginger,[[0,.07,.07],[.25,.155,.15],[.52,.218,.21,.04],[.69,.204,.2,.09]])
  rings(tail,cream,[[.689,.205,.201,.09],[.84,.157,.15,.15],[.99,.077,.079,.23],[1.08,0,0,.29]])

  // Dust stays at the contact point as the fox moves away.
  const puffGeometry=new T.IcosahedronGeometry(1,1)
  const dust=Array.from({length:24},()=>{
    const puff=new T.Mesh(puffGeometry,new T.MeshBasicMaterial({
      color:0xfff1d7,transparent:true,depthWrite:false
    }))
    puff.visible=false
    scene.add(puff)
    return {puff,velocity:new T.Vector3(),age:0}
  })
  let nextPuff=0,dustDelay=0
  function clearDust(){
    for(const {puff} of dust)puff.visible=false
    dustDelay=0
  }
  function updateDust(dt,side,distance,sliding){
    for(const particle of dust){
      const {puff,velocity}=particle
      if(!puff.visible)continue
      particle.age+=dt
      const t=particle.age/.32
      if(t>=1){puff.visible=false;continue}
      puff.position.addScaledVector(velocity,dt)
      puff.scale.setScalar(particle.radius*(.4+t))
      puff.material.opacity=.55*(1-t)*(1-t)
    }
    dustDelay-=dt
    if(!side || dustDelay>0)return
    dustDelay=sliding ? .055 : .037
    for(let i=0;i<3;i++){
      const particle=dust[nextPuff++%dust.length]
      const {puff,velocity}=particle
      particle.age=0
      particle.radius=.09+Math.random()*.12
      puff.position.set(side*(distance-.035),.19+Math.random()*.17,Math.random()*.26)
        .applyQuaternion(root.quaternion).add(root.position)
      velocity.set(-side*(.3+Math.random()),.25+Math.random(),Math.random()-.3)
        .applyQuaternion(root.quaternion)
      puff.scale.setScalar(.05)
      puff.material.opacity=.5
      puff.visible=true
    }
  }

  // Aim a limb's local down axis at a paw target in the fox's frame.
  const down=new T.Vector3(0,-1,0),reach=new T.Vector3(),inverse=new T.Quaternion()
  function plant(limb,x,y,z,length){
    reach.set(x,y,z).sub(body.position).applyQuaternion(inverse).sub(limb.position)
    limb.scale.y=reach.length()/length
    limb.quaternion.setFromUnitVectors(down,reach.normalize())
  }
  let time=0, stride=0
  function animate(dt,run,airborne,climbing,climbDirection=0,sliding=false,side=0,distance=0,low=false,longJump=false){
    time+=dt
    stride+=dt*(climbing?10*climbDirection:run*13)
    const swing=Math.sin(stride)*(climbing?1:run)
    body.position.set(0,.46+(airborne ? .035 : .046*Math.abs(swing)),0)
    body.rotation.set(climbing?0:-.14*run,0,0)
    head.rotation.set(.09*run+.038*Math.sin(time*2.8),0,.034*Math.sin(time*2))
    tail.rotation.order='YXZ'
    tail.rotation.y=.48+.23*Math.sin(time*3)+.17*swing
    tail.rotation.x=1.24+.19*run+.09*Math.cos(time*3)
    if(low){
      body.position.y=.24
      body.rotation.x=1.15
      head.rotation.x=-1.04
      tail.rotation.x=.15
    }else if(longJump){
      body.rotation.x=-.66
      head.rotation.x=.52
      tail.rotation.x=1.86
    }
    if(side){
      body.position.set(side*(distance-.41),.48+.025*Math.sin(stride*2),0)
      body.rotation.set(sliding ? .08:-.17,sliding ? -side*.45 : 0,side*(sliding ? .24:.34))
      head.rotation.set(sliding ? -.15 : .06,side*(sliding?1.88:.13),-side*.17)
      tail.rotation.y=-side*(.52+.13*Math.sin(time*5))
      inverse.copy(body.quaternion).invert()
    }
    for(const {arm,leg,eye,s} of limbs){
      eye.scale.y=time%4.3 > 4.18 ? .1 : 1
      arm.scale.y=leg.scale.y=1
      leg.rotation.set(s*(airborne ? .58 : .79*swing),0,0)
      arm.rotation.set(climbing?2+s*swing*.83:-s*swing*.88,0,s*(airborne?1.14:.16))
      if(low || longJump){
        leg.rotation.x=low ? .22+s*.08 : -.64+s*.34
        arm.rotation.set(low ? -1.12 : -1.02,0,s*(low ? .45 : .84))
      }
      if(!side)continue
      if(s===side){
        plant(arm,side*(distance-.07),sliding?1.04:1.18,sliding ? -.26 : -.12,.34)
      }else{
        arm.rotation.set(sliding ? .64:-s*swing*.75,0,s*(sliding ? .62:.48))
      }
      // Each paw travels back on the wall, then lifts clear on the return.
      const lift=sliding?0:Math.max(0,-s*Math.cos(stride))
      const z=sliding?s*.17:s*Math.sin(stride)*.28
      plant(leg,side*(distance-.09-.11*lift),.19+.05*lift+s*side*.025,z,.4)
    }
    updateDust(dt,side,distance,sliding)
  }
  animate(0,0,false,false)
  return {root,animate,clearDust}
}
