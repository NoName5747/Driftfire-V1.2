import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

window.addEventListener("contextmenu",e=>e.preventDefault())

/* GAME STATE */

// --- Upgrade bar ---
const upgradeBar = document.getElementById("upgradeBar");
let upgradeProgress = 0; // 0% -> 100%
const POINTS_PER_UPGRADE = 1; // 1 point = 10% (will scale in calculation)

let upgradeActive = false; // NEW: true while upgrade menu is open


const SHOTGUN_COOLDOWN = 3
let lastShotgun = -10
let jumpMomentum = 0
let lastYaw = 0

// --- MEGA JUMP SETTINGS ---
const MEGA_JUMP_WINDOW = 0.18   // seconds between jumps to chain
const MEGA_CONVERT = 0.8        // % of horizontal speed converted to vertical

let lastJumpTime = -10

let gameRunning=false
let gameTime=0
let score=0
let health=3

const SHOOT_COOLDOWN=0.3
const DASH_COOLDOWN=5

let lastShot=0
let lastDash=-10

const ENEMY_SPAWN_MULTIPLIER=1.0
const ENEMY_SPEED_MULTIPLIER=1.0

const SWARM_MIN=40
const SWARM_MAX=70


const speedEl = document.getElementById("speed")


let nextSpawnTime=3
let nextBurstTime=15
let nextSwarmTime=60

const DAMAGE_COOLDOWN=1.2

/* UI */

const settings=document.getElementById("settings")
const fovSlider=document.getElementById("fovSlider")
const sensSlider=document.getElementById("sensSlider")
const volumeSlider=document.getElementById("volumeSlider")
const closeSettings=document.getElementById("closeSettings")

let mouseSensitivity=0.002

const menu=document.getElementById("menu")
const startBtn=document.getElementById("startBtn")
const optionsBtn=document.getElementById("optionsBtn")

const timeEl=document.getElementById("time")
const scoreEl=document.getElementById("score")
const healthEl=document.getElementById("health")

const deathEl=document.getElementById("death")
const deathStats=document.getElementById("deathStats")

const swarmWarning=document.getElementById("swarmWarning")
let settingsFromMenu = false

// Upgrade system
const upgradeUI = document.getElementById("upgradeUI");
let gamePausedForUpgrade = false; // tracks if game is paused for upgrade

// --- Upgrade event ---
function triggerUpgradeEvent() {
    if (upgradeActive) return; 
    upgradeActive = true;
    gamePausedForUpgrade = true;
    gameRunning = false;

    // show upgrade UI
    upgradeUI.style.display = "flex";

    // unlock cursor so player can click
    document.exitPointerLock();

    const upgradeCards = document.querySelectorAll(".upgradeCard");
    const upgrades = ["Speed +2", "Jump +2", "Piercing Bullets"];

    upgradeCards.forEach((card, i) => {
        card.innerText = upgrades[i];
        card.onclick = () => {
            console.log(`Selected upgrade: ${upgrades[i]}`);

    // hide upgrade UI
    upgradeUI.style.display = "none";

    // resume game
    gameRunning = true;
    gamePausedForUpgrade = false;
    upgradeProgress = 0;
    upgradeBar.style.width = "0%";
    upgradeActive = false;

    // re-lock pointer so first-person controls work
    renderer.domElement.requestPointerLock();
};
    });
}
function updateHealth(){
healthEl.innerText="❤️".repeat(health)
}

/* START GAME */

startBtn.onclick=()=>{

clearWorld()

menu.style.display="none"
deathEl.style.display="none"

gameRunning=true
gameTime=0
score=0
health=3



updateHealth()

timeEl.innerText=0
scoreEl.innerText=0

}

optionsBtn.onclick=()=>{

settingsFromMenu = true

menu.style.display="none"
settings.style.display="flex"

}
/* TIMER */

setInterval(()=>{

if(!gameRunning || gamePausedForUpgrade) return; // pause updates during upgrade UI

gameTime++
timeEl.innerText=gameTime

},1000)

/* THREE */

const scene=new THREE.Scene()
scene.background=new THREE.Color(0x87ceeb)
scene.fog=new THREE.Fog(0x87ceeb,250,1000)

const camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,0.1,3000)
camera.rotation.order = "YXZ"

// --- AUDIO SETUP ---
const listener = new THREE.AudioListener();
camera.add(listener);

const audioLoader = new THREE.AudioLoader();

// --- Shoot sound ---
let shootBuffer;

audioLoader.load(
"sounds/219456__qubodup__steampunk-crossbow-shot-2.wav",
function(buffer){
    shootBuffer = buffer;
});

// --- Shotgun sound ---
const shotgunSound = new THREE.Audio(listener);
audioLoader.load(
  "sounds/734059__dthetech__dd-shotgun-2b.wav",
  function(buffer){
    shotgunSound.setBuffer(buffer);
    shotgunSound.setVolume(0.8);
  }
);

// --- Jump sound ---
const jumpSound = new THREE.Audio(listener);
audioLoader.load(
  "sounds/792768__m7med807__jump_asphalt_04.wav",
  function(buffer){
    jumpSound.setBuffer(buffer);
    jumpSound.setVolume(0.7);
  }
);

// --- Enemy death sound ---
let deathBuffer;

audioLoader.load(
"sounds/386024__taramg__deathgroan001.wav",
function(buffer){
    deathBuffer = buffer;
});

// --- Swarm warning sound ---
const swarmSound = new THREE.Audio(listener);
audioLoader.load(
  "sounds/478280__joao_janz__alarm-2_1.wav",
  function(buffer){
    swarmSound.setBuffer(buffer);
    swarmSound.setVolume(1.0);
  }
);


const renderer=new THREE.WebGLRenderer({antialias:true})
renderer.setSize(innerWidth,innerHeight)
document.body.appendChild(renderer.domElement)

// --- CLICK TO LOCK POINTER (first-person) ---
renderer.domElement.addEventListener("click", () => {
    // only lock pointer if upgrade UI is NOT active
    if (!upgradeActive && !gamePausedForUpgrade) {
        renderer.domElement.requestPointerLock();
    }
});

scene.add(new THREE.AmbientLight(0xffffff,0.5))

const sun=new THREE.DirectionalLight(0xffffff,1)
sun.position.set(300,400,200)
scene.add(sun)

/* WORLD */

const CHUNK_SIZE=70
const VIEW_DISTANCE=5
const SEA_LEVEL=-2

const chunks=new Map()
const enemies=[]
const bullets=[]

/* TERRAIN */

function noise(x,z,s){
return Math.sin(x*s+Math.cos(z*s*1.31))*Math.cos(z*s+Math.sin(x*s*1.17))
}

function heightFn(x,z){

let h=
noise(x,z,0.015)*2.0+
noise(x+300,z-200,0.035)*1.2+
noise(x+600,z+600,0.09)*0.4

h+=noise(x,z,0.028)*2.4

h=Math.sign(h)*Math.pow(Math.abs(h),1.4)

return h

}



/* TREES */

function spawnTree(x,z){

const y=heightFn(x,z)
if(y<SEA_LEVEL)return

const trunk=new THREE.Mesh(
new THREE.CylinderGeometry(0.2,0.25,2),
new THREE.MeshStandardMaterial({color:0x6b4f2a})
)

trunk.position.set(x,y+1,z)

const leaves=new THREE.Mesh(
new THREE.ConeGeometry(1.2,2.5,6),
new THREE.MeshStandardMaterial({color:0x1b5e20})
)

leaves.position.set(x,y+3,z)

scene.add(trunk)
scene.add(leaves)

}

/* ENEMY */

function spawnEnemy(x,z){

const y=heightFn(x,z)
if(y<SEA_LEVEL+1)return

let baseSpeed=(5+gameTime*0.25)*ENEMY_SPEED_MULTIPLIER
let maxSpeed=player.baseSpeed*1.15
let speed=Math.min(baseSpeed,maxSpeed)

const mesh=new THREE.Mesh(
new THREE.CapsuleGeometry(0.7,1.8,4,8),
new THREE.MeshStandardMaterial({color:0xaa0000})
)

mesh.position.set(x,y+1.5,z)
scene.add(mesh)

enemies.push({
mesh,
speed,
radius:1,
lastHit:-10
})

}

/* SPAWN DIRECTOR */

function spawnEnemyNearPlayer(){

let angle=Math.random()*Math.PI*2
let distance=30+Math.random()*50

let x=player.pos.x+Math.cos(angle)*distance
let z=player.pos.z+Math.sin(angle)*distance

spawnEnemy(x,z)

}

function directorUpdate(){

if(gameTime>=nextSpawnTime){

spawnEnemyNearPlayer()
nextSpawnTime=gameTime+3

}

if(gameTime>=nextBurstTime){

for(let i=0;i<6;i++)
spawnEnemyNearPlayer()

nextBurstTime=gameTime+25

}

if(gameTime>=nextSwarmTime){

triggerSwarm()
nextSwarmTime=gameTime+90

}

}

/* SWARM */

function triggerSwarm(){

if(swarmSound.isPlaying) swarmSound.stop();
swarmSound.play();

swarmWarning.style.display="block"

setTimeout(()=>{

swarmWarning.style.display="none"

let amount=SWARM_MIN+Math.floor(Math.random()*(SWARM_MAX-SWARM_MIN))

for(let i=0;i<amount;i++)
spawnEnemyNearPlayer()

},2000)

}

/* BULLET */

function shoot(){

if(!gameRunning)return
if(performance.now()-lastShot < SHOOT_COOLDOWN*1000)return

lastShot=performance.now()

const dir=new THREE.Vector3()
camera.getWorldDirection(dir)

const mesh=new THREE.Mesh(
new THREE.SphereGeometry(0.15),
new THREE.MeshBasicMaterial({color:0xffff00})
)

mesh.position.copy(camera.position)
scene.add(mesh)

bullets.push({
mesh,
vel:dir.multiplyScalar(100)
})

// play shooting sound
if(shootBuffer){
    const sound = new THREE.Audio(listener);
    sound.setBuffer(shootBuffer);
    sound.setVolume(0.6);
    
        const pitch = 1.25;
    sound.setPlaybackRate(pitch);

    sound.play();
}

}

/* SHOTGUN */

window.addEventListener("mousedown",e=>{
if(e.button===0)shoot()
})

window.addEventListener("mousedown",e=>{

if(e.button===0) shoot()

if(e.button===2) shotgun()

})


function shotgun(){

if(!gameRunning) return
if(gameTime-lastShotgun < SHOTGUN_COOLDOWN) return

lastShotgun = gameTime

const dir = new THREE.Vector3()
camera.getWorldDirection(dir)

for(let i=0;i<7;i++){

const spread = dir.clone()

spread.x += (Math.random()-0.5)*0.15
spread.y += (Math.random()-0.5)*0.15
spread.z += (Math.random()-0.5)*0.15

spread.normalize()

const mesh = new THREE.Mesh(
new THREE.SphereGeometry(0.15),
new THREE.MeshBasicMaterial({color:0xffcc66})
)

mesh.position.copy(camera.position)

scene.add(mesh)

bullets.push({
mesh,
vel:spread.multiplyScalar(28)
})

}

// play shotgun sound
if(shotgunSound.isPlaying) shotgunSound.stop();
shotgunSound.play();


}

/* DASH */

let dashVelocity=new THREE.Vector3()

addEventListener("keydown",e=>{

if(e.code==="ShiftLeft"){

if(gameTime-lastDash < DASH_COOLDOWN)return

lastDash=gameTime

const dir=new THREE.Vector3()
camera.getWorldDirection(dir)
dir.y=0
dir.normalize()

dashVelocity.copy(dir.multiplyScalar(40))

}

})

/* PLAYER */

const player = {
    pos: new THREE.Vector3(0,0,0),
    vel: new THREE.Vector3(),
    moveVel: new THREE.Vector3(),
    baseSpeed: 15,
    sprintMultiplier: 1.8,
    jump: 13,
    gravity: -28,
    yaw: 0,
    pitch: 0,
    grounded: false,
    jumpMomentum: 0 // NEW
}

// --- INITIAL PLAYER SPAWN ---
const spawnX = 0;
const spawnZ = 0;

// generate surrounding chunks first
updateChunks(spawnX, spawnZ);

// now get terrain height at spawn
const spawnY = heightFn(spawnX, spawnZ) + 1.6; // 1.6 = player height offset

player.pos.set(spawnX, spawnY, spawnZ);
player.vel.set(0, 0, 0);
player.grounded = true;
function createChunk(cx,cz){

  const key=cx+","+cz
  if(chunks.has(key)) return

  // TERRAIN
  const geo=new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, 32, 32)
  geo.rotateX(-Math.PI/2)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+cx*CHUNK_SIZE
    const z=pos.getZ(i)+cz*CHUNK_SIZE
    pos.setY(i,heightFn(x,z))
  }
  geo.computeVertexNormals()
  const mat=new THREE.MeshStandardMaterial({color:0x3a7d3a, flatShading:false})
  const mesh=new THREE.Mesh(geo,mat)
  mesh.position.set(cx*CHUNK_SIZE,0,cz*CHUNK_SIZE)
  scene.add(mesh)
  chunks.set(key,mesh)

  // TREES
  for(let i=0;i<6;i++){
    const tx=cx*CHUNK_SIZE+(Math.random()-0.5)*CHUNK_SIZE
    const tz=cz*CHUNK_SIZE+(Math.random()-0.5)*CHUNK_SIZE
    if(Math.random()<0.25) spawnTree(tx,tz)
  }

  // WATER
  const waterGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE)
  waterGeo.rotateX(-Math.PI/2)
  const waterMat = new THREE.MeshStandardMaterial({
    color:0x3399ff,
    transparent:true,
    opacity:0.6
  })
  const water = new THREE.Mesh(waterGeo, waterMat)
  water.position.set(cx*CHUNK_SIZE, SEA_LEVEL, cz*CHUNK_SIZE)
  scene.add(water)
}

/* INPUT */

const keys={}

addEventListener("keydown",e=>keys[e.code]=true)
addEventListener("keyup",e=>keys[e.code]=false)

// --- POINTER LOCK TRACKING ---
let pointerLocked = false;

document.addEventListener("pointerlockchange", () => {
    pointerLocked = (document.pointerLockElement === renderer.domElement);
    // sync yaw so movement continues smoothly after unlock/lock
    lastYaw = player.yaw;
});

addEventListener("mousemove", e => {
    if (!pointerLocked) return;

    player.yaw -= e.movementX * mouseSensitivity;
    player.pitch -= e.movementY * mouseSensitivity;
    player.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, player.pitch));
});

fovSlider.oninput = ()=>{
camera.fov = parseFloat(fovSlider.value)
camera.updateProjectionMatrix()
}

sensSlider.oninput = ()=>{
mouseSensitivity = parseFloat(sensSlider.value)
}

volumeSlider.oninput = ()=>{
listener.setMasterVolume(parseFloat(volumeSlider.value))
}

addEventListener("keydown", e => {

if(e.code !== "Escape") return

if(settings.style.display === "flex"){

    settings.style.display = "none"

    if(settingsFromMenu){
        menu.style.display = "flex"
        settingsFromMenu = false
    }else if(gameRunning){
        renderer.domElement.requestPointerLock()
    }

}else{

    if(gameRunning){
        settingsFromMenu = false
        settings.style.display = "flex"
        document.exitPointerLock()
    }

}

})

closeSettings.onclick=()=>{

settings.style.display="none"

if(settingsFromMenu){
    menu.style.display="flex"
    settingsFromMenu = false
}else if(gameRunning){
    renderer.domElement.requestPointerLock()
}

}

/* CLEAR WORLD */

function clearWorld(){

for(let e of enemies)
scene.remove(e.mesh)

for(let b of bullets)
scene.remove(b.mesh)

enemies.length=0
bullets.length=0

}

/* DIE */

function die(){

gameRunning=false
clearWorld()

deathStats.innerText="Score: "+score+"   Time: "+gameTime+"s"

deathEl.style.display="flex"

setTimeout(()=>{
location.reload()
},3500)
}

/* LOOP */

let last=performance.now()

function updateChunks(px,pz){

const cx=Math.floor(px/CHUNK_SIZE)
const cz=Math.floor(pz/CHUNK_SIZE)

for(let x=cx-VIEW_DISTANCE;x<=cx+VIEW_DISTANCE;x++)
for(let z=cz-VIEW_DISTANCE;z<=cz+VIEW_DISTANCE;z++)
createChunk(x,z)

}

function animate(){

requestAnimationFrame(animate)

if(!gameRunning)return

const now=performance.now()
const dt=Math.min((now-last)/1000,0.05)
last=now

updateChunks(player.pos.x,player.pos.z)
directorUpdate()

const forward=new THREE.Vector3()
camera.getWorldDirection(forward)
forward.y=0
forward.normalize()

const right=new THREE.Vector3()
.crossVectors(forward,new THREE.Vector3(0,1,0))
.normalize()



// --- ACCELERATION MOVEMENT SYSTEM ---

const accel = 35
const friction = 100
const speed = player.baseSpeed

const targetVel = new THREE.Vector3()

if(keys["KeyW"]) targetVel.addScaledVector(forward, speed)
if(keys["KeyS"]) targetVel.addScaledVector(forward, -speed)
if(keys["KeyA"]) targetVel.addScaledVector(right, -speed)
if(keys["KeyD"]) targetVel.addScaledVector(right, speed)

// --- TRUE ACCELERATION SYSTEM ---

const accelRate = accel * dt

// difference between current velocity and target velocity
const velDiff = new THREE.Vector3().subVectors(targetVel, player.moveVel)

// limit how much we accelerate this frame
if(velDiff.length() > accelRate){
    velDiff.normalize().multiplyScalar(accelRate)
}

// apply acceleration
player.moveVel.add(velDiff)


// friction when no keys pressed
if(targetVel.lengthSq() === 0){

    const drop = friction * dt
    const velLength = player.moveVel.length()

    const newSpeed = Math.max(velLength - drop, 0)

    if(velLength > 0){
        player.moveVel.multiplyScalar(newSpeed / velLength)
    }

}

// slight air control reduction
if(!player.grounded){
player.moveVel.multiplyScalar(0.98)
}

// --- STRAFE ACCELERATION (forward boost when turning) ---

const yawDelta = player.yaw - lastYaw
lastYaw = player.yaw

const turnSpeed = yawDelta / dt

if(!player.grounded){

    const strafeAccel = 50

    // turning RIGHT while holding D
    if(keys["KeyA"] && turnSpeed > 0){
        player.moveVel.addScaledVector(forward, strafeAccel * dt)
    }

    // turning LEFT while holding A
    if(keys["KeyD"] && turnSpeed < 0){
        player.moveVel.addScaledVector(forward, strafeAccel * dt)
    }

}

// move player
player.pos.addScaledVector(player.moveVel, dt)

/* falling acceleration */

if(!player.grounded && keys["KeyW"])
player.pos.addScaledVector(forward,speed*0.10*dt)

player.pos.addScaledVector(dashVelocity,dt)

player.vel.y+=player.gravity*dt
player.pos.y+=player.vel.y*dt

const groundY=heightFn(player.pos.x,player.pos.z)

if(player.pos.y<=groundY+1.6){

player.vel.y=0
player.pos.y=groundY+1.6

if(keys["Space"])
dashVelocity.multiplyScalar(0.9)
else
dashVelocity.set(0,0,0)

player.grounded=true

}else player.grounded=false

if(keys["Space"] && player.grounded){

    const nowTime = performance.now() / 1000
    const timeSinceJump = nowTime - lastJumpTime
    lastJumpTime = nowTime

    // normal jump
    player.vel.y += player.jump

    // check for chained jump
    if(timeSinceJump < MEGA_JUMP_WINDOW){

        // horizontal speed
        const horizontalSpeed = player.moveVel.length()

        // convert horizontal -> vertical
        const convert = horizontalSpeed * MEGA_CONVERT

        player.vel.y += convert

        // remove that horizontal speed
        player.moveVel.multiplyScalar(1 - MEGA_CONVERT)

    }

    if(jumpSound.isPlaying) jumpSound.stop()
    jumpSound.play()
}

// decay jump momentum while in air
if(!player.grounded){
    player.jumpMomentum *= 0.92
} else if(player.grounded && !keys["Space"]){
    player.jumpMomentum = 0
}

/* FULL 3D SPEED CALCULATION */

const realVelocity = new THREE.Vector3()

// horizontal movement
realVelocity.add(player.moveVel)

// vertical movement
realVelocity.y += player.vel.y

// dash
realVelocity.add(dashVelocity)

const totalSpeed = realVelocity.length()

speedEl.innerText = Math.round(totalSpeed)

/* SMOOTH SPEED FOV */

const baseFOV = parseFloat(fovSlider.value)

const targetFOV = baseFOV + Math.min(totalSpeed * 0.5, 100)

// smooth interpolation
camera.fov += (targetFOV - camera.fov) * 0.04

camera.updateProjectionMatrix()

/* BULLETS & UPGRADE LOGIC */
for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];

    // move bullet
    b.mesh.position.addScaledVector(b.vel, dt);

    // remove bullets that fall below terrain
    if (b.mesh.position.y < heightFn(b.mesh.position.x, b.mesh.position.z)) {
        scene.remove(b.mesh);
        bullets.splice(i, 1);
        continue;
    }

    // check collisions with enemies
    for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        const dist = b.mesh.position.distanceTo(e.mesh.position);

        if (dist < 1) {
            // remove bullet & enemy
            scene.remove(e.mesh);
            scene.remove(b.mesh);
            enemies.splice(j, 1);
            bullets.splice(i, 1);

            // increment score
            score++;
            scoreEl.innerText = score;

            // --- Upgrade bar logic ---
            upgradeProgress += 10; // each kill = 10%
            if (upgradeProgress >= 100) {
                upgradeProgress = 100;
                upgradeBar.style.width = upgradeProgress + "%";

                // trigger upgrade UI
                triggerUpgradeEvent();
            } else {
                upgradeBar.style.width = upgradeProgress + "%";
            }

            // play enemy death sound
            if (deathBuffer) {
                const sound = new THREE.Audio(listener);
                sound.setBuffer(deathBuffer);
                sound.setVolume(1.0);
                sound.play();
            }

            break; // stop checking other enemies for this bullet
        }
    }
}

/* ENEMY MOVEMENT & COLLISIONS */
for (let e of enemies) {
    // avoid other enemies
    for (let other of enemies) {
        if (e === other) continue;
        const d = e.mesh.position.distanceTo(other.mesh.position);
        if (d < 1.8) {
            const push = new THREE.Vector3()
                .subVectors(e.mesh.position, other.mesh.position)
                .normalize()
                .multiplyScalar(0.02);
            e.mesh.position.add(push);
        }
    }

    // move towards player
    const dir = new THREE.Vector3().subVectors(player.pos, e.mesh.position);
    dir.y = 0;
    const dist = dir.length();

    if (dist < 1.5) {
        if (gameTime - e.lastHit > DAMAGE_COOLDOWN) {
            health--;
            updateHealth();
            e.lastHit = gameTime;

            if (health <= 0) die();
        }
        continue;
    }

    if (dist < 120) {
        dir.normalize();
        const nextX = e.mesh.position.x + dir.x * e.speed * dt;
        const nextZ = e.mesh.position.z + dir.z * e.speed * dt;
        const nextY = heightFn(nextX, nextZ);

        if (nextY > SEA_LEVEL + 0.5) {
            e.mesh.position.x = nextX;
            e.mesh.position.z = nextZ;
            e.mesh.position.y = nextY + 1.5;
        } else {
            // attempt side-step
            const side = new THREE.Vector3(-dir.z, 0, dir.x);
            const sx = e.mesh.position.x + side.x * e.speed * dt;
            const sz = e.mesh.position.z + side.z * e.speed * dt;
            const sy = heightFn(sx, sz);

            if (sy > SEA_LEVEL + 0.5) {
                e.mesh.position.x = sx;
                e.mesh.position.z = sz;
                e.mesh.position.y = sy + 1.5;
            }
        }
    }

    // update camera after enemies move
    camera.position.set(player.pos.x, player.pos.y, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
}

renderer.render(scene,camera)

}

animate()