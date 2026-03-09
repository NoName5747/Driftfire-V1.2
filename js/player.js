import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"

export const player = {

pos: new THREE.Vector3(0,0,0),
vel: new THREE.Vector3(),
moveVel: new THREE.Vector3(),

stats:{
baseSpeed:15,
sprintMultiplier:1.8,
jump:13,
gravity:-28
},

yaw:0,
pitch:0,
grounded:false,
jumpMomentum:0

}