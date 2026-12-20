// Local origin at the paws, facing -Z. All dimensions are in level units.
function createFox() {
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

  let time=0, stride=0
  function animate(dt,run,airborne,climbing,climbDirection=0,sliding=false,lean=0){
    time+=dt
    stride+=dt*(climbing?10*climbDirection:run*13)
    const swing=Math.sin(stride)*(climbing?1:run)
    body.position.y=.46+(airborne ? .035 : .046*Math.abs(swing))
    body.rotation.z=lean*.32
    body.rotation.x=climbing?0:-.14*run
    head.rotation.x=.09*run+.038*Math.sin(time*2.8)
    head.rotation.z=.034*Math.sin(time*2)
    tail.rotation.order='YXZ'
    tail.rotation.y=.48+.23*Math.sin(time*3)+.17*swing
    tail.rotation.x=1.24+.19*run+.09*Math.cos(time*3)
    for(const {arm,leg,eye,s} of limbs){
      eye.scale.y=time%4.3 > 4.18 ? .1 : 1
      leg.rotation.x=sliding ? .65+s*.24 : s*(airborne ? .58 : .79*swing)
      arm.rotation.x=sliding ? 1.8+s*.32 : climbing?2+s*swing*.83:-s*swing*.88
      arm.rotation.z=s*(airborne && !sliding ? 1.14 : .16)
    }
  }
  animate(0,0,false,false)
  return {root,animate}
}
