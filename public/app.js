// App configuration and state
const API_URL = '/api';

const state = {
  user: null,
  token: localStorage.getItem('token') || null,
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  updateNav();
  setup3DBackground();
});

// Authentication methods
function initAuth() {
  const storedUser = localStorage.getItem('user');
  if (storedUser) {
    try {
      state.user = JSON.parse(storedUser);
    } catch (e) {
      console.error('Failed to parse user data');
    }
  }
}

function updateNav() {
  const authLinks = document.getElementById('auth-links');
  const userMenu = document.getElementById('user-menu');
  
  if (state.token && state.user) {
    if(authLinks) authLinks.classList.add('d-none');
    if(userMenu) {
      userMenu.classList.remove('d-none');
      document.getElementById('nav-user-name').textContent = state.user.name;
    }
  } else {
    if(authLinks) authLinks.classList.remove('d-none');
    if(userMenu) userMenu.classList.add('d-none');
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  state.token = null;
  state.user = null;
  window.location.href = '/login.html';
}

// Global API Request handler
async function apiRequest(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  // If we are sending FormData, browser needs to set Content-Type automatically with boundary
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'API Request Failed');
  }
  return data;
}

// Format currency
function formatCurrency(amount) {
  return new Intl.NumberFormat('uz-UZ', { style: 'currency', currency: 'UZS' }).format(amount);
}

// 3D Background Setup with Three.js
function setup3DBackground() {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas || !window.THREE) return;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  // Teal floating objects
  const geometries = [
    new THREE.TorusGeometry(10, 3, 16, 100),
    new THREE.IcosahedronGeometry(7, 1),
    new THREE.OctahedronGeometry(5, 0)
  ];
  
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x14b8a6,
    metalness: 0.1,
    roughness: 0.2,
    transparent: true,
    opacity: 0.7,
    wireframe: true
  });

  const meshes = [];

  for(let i = 0; i < 30; i++) {
    const geo = geometries[Math.floor(Math.random() * geometries.length)];
    const mesh = new THREE.Mesh(geo, material);
    
    mesh.position.x = (Math.random() - 0.5) * 200;
    mesh.position.y = (Math.random() - 0.5) * 200;
    mesh.position.z = (Math.random() - 0.5) * 100 - 50;
    
    mesh.rotation.x = Math.random() * Math.PI;
    mesh.rotation.y = Math.random() * Math.PI;
    
    const scale = Math.random() * 0.5 + 0.1;
    mesh.scale.set(scale, scale, scale);
    
    // Animation properties
    mesh.userData = {
      rotSpeedX: (Math.random() - 0.5) * 0.01,
      rotSpeedY: (Math.random() - 0.5) * 0.01,
      floatSpeed: (Math.random() - 0.5) * 0.02,
      originY: mesh.position.y
    };
    
    scene.add(mesh);
    meshes.push(mesh);
  }

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);
  
  const pointLight = new THREE.PointLight(0x5eead4, 2);
  pointLight.position.set(20, 20, 20);
  scene.add(pointLight);

  camera.position.z = 50;

  // Mouse interaction
  let mouseX = 0;
  let mouseY = 0;

  document.addEventListener('mousemove', (event) => {
    mouseX = (event.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(event.clientY / window.innerHeight) * 2 + 1;
  });

  // Animation Loop
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const time = clock.getElapsedTime();

    meshes.forEach((mesh, index) => {
      mesh.rotation.x += mesh.userData.rotSpeedX;
      mesh.rotation.y += mesh.userData.rotSpeedY;
      mesh.position.y = mesh.userData.originY + Math.sin(time + index) * 5;
    });

    // Parallax camera movement
    camera.position.x += (mouseX * 10 - camera.position.x) * 0.05;
    camera.position.y += (mouseY * 10 - camera.position.y) * 0.05;
    camera.lookAt(scene.position);

    renderer.render(scene, camera);
  }

  animate();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}
