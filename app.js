// =========================================================
// 1. BASE DE DATOS DE PRODUCTOS (Simulada)
// =========================================================
const baseDatosProductos = [
    { id: 'aviador', marca: 'Ray-Ban', modelo: 'Aviator Classic', precio: 150.00, img: 'aviador.png', tag: 'Top Ventas' },
    { id: 'holbrook', marca: 'Oakley', modelo: 'Holbrook', precio: 180.00, img: 'holbrook.png', tag: 'Premium' },
    { id: 'trujillo', marca: 'Lens Group', modelo: 'Trujillo Urbano', precio: 110.00, img: 'trujillo.png', tag: 'Exclusivo' }
];

// =========================================================
// 2. RENDERIZAR CATÁLOGO DINÁMICAMENTE
// =========================================================
const contenedorCatalogo = document.getElementById('catalogo-dinamico');
const contenedorBotonesRapidos = document.getElementById('botones-cambio-rapido');

function renderizarWeb() {
    baseDatosProductos.forEach(producto => {
        // Generar Tarjetas del Catálogo
        const tarjeta = document.createElement('div');
        tarjeta.className = 'producto-card';
        tarjeta.innerHTML = `
            <div class="imagen-container">
                <span class="tag">${producto.tag}</span>
                <img src="${producto.img}" alt="${producto.modelo}" onerror="this.src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='">
            </div>
            <div class="info-producto">
                <p class="marca">${producto.marca}</p>
                <h3>${producto.modelo}</h3>
                <p class="precio">S/ ${producto.precio.toFixed(2)}</p>
                <div class="card-actions">
                    <button class="btn-probar" data-id="${producto.id}">
                        <svg width="20" height="20" fill="currentColor" viewBox="0 0 16 16"><path d="M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"/><path d="M0 8s3-5.5 8-5.5S16 8 16 8s-3 5.5-8 5.5S0 8 0 8zm8 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/></svg>
                        Probador AR
                    </button>
                    <button class="btn-detalles">Ver Detalles</button>
                </div>
            </div>
        `;
        contenedorCatalogo.appendChild(tarjeta);

        // Generar Botones Rápidos en el panel lateral del VTO
        const btnRapido = document.createElement('button');
        btnRapido.className = 'select-model';
        btnRapido.setAttribute('data-id', producto.id);
        btnRapido.textContent = producto.modelo;
        contenedorBotonesRapidos.appendChild(btnRapido);
    });
}
renderizarWeb();

// =========================================================
// 3. LÓGICA DEL PROBADOR VIRTUAL (VTO) Y CÁMARA
// =========================================================
const modal = document.getElementById('vto-modal');
const video = document.getElementById('webcam');
const canvas = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const txtModelo = document.getElementById('vto-modelo-titulo');
const txtPrecio = document.getElementById('vto-modelo-precio');

let streamActual = null;
let deteccionActiva = false;
let currentProducto = baseDatosProductos[0];

// NUEVO: Variable para rastrear el color seleccionado
let currentColor = null; 

// Precargar imágenes para que la IA dibuje rápido
const imagenesVTO = {};
baseDatosProductos.forEach(prod => {
    imagenesVTO[prod.id] = new Image();
    imagenesVTO[prod.id].src = prod.img;
});

// Configurar el motor de MediaPipe
const faceMesh = new FaceMesh({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}` });
faceMesh.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });

// El "Cerebro" que dibuja los lentes
faceMesh.onResults((resultados) => {
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (resultados.multiFaceLandmarks && resultados.multiFaceLandmarks.length > 0) {
        const puntos = resultados.multiFaceLandmarks[0];
        const ojoIzq = puntos[33], ojoDer = puntos[263]; 
        
        const xIzq = ojoIzq.x * canvas.width, yIzq = ojoIzq.y * canvas.height;
        const xDer = ojoDer.x * canvas.width, yDer = ojoDer.y * canvas.height;

        const distancia = Math.hypot(xDer - xIzq, yDer - yIzq);
        const imgObj = imagenesVTO[currentProducto.id];
        
        if (!imgObj.complete || imgObj.naturalWidth === 0) return;
        
        const ancho = distancia * 2.5; 
        const alto = ancho * (imgObj.height / imgObj.width);
        const centroX = (xIzq + xDer) / 2;
        const centroY = ((yIzq + yDer) / 2) + (alto * 0.06); // Ajuste fino para la nariz
        const angulo = Math.atan2(yDer - yIzq, xDer - xIzq);

        // ==========================================
        // DIBUJO Y TINTE DINÁMICO DE LA MONTURA
        // ==========================================
        ctx.save();
        ctx.translate(centroX, centroY);
        ctx.rotate(angulo);
        
        // 1. Dibujamos los lentes base
        ctx.drawImage(imgObj, -ancho / 2, -alto / 2, ancho, alto);
        
        // 2. Si el usuario seleccionó un color, aplicamos la magia de fusión
        if (currentColor && currentColor !== 'rgb(0, 0, 0)') { // Evitamos teñir de negro sobre negro
            ctx.globalCompositeOperation = 'source-atop'; 
            ctx.fillStyle = currentColor;
            ctx.fillRect(-ancho / 2, -alto / 2, ancho, alto);
            
            ctx.globalCompositeOperation = 'multiply'; 
            ctx.drawImage(imgObj, -ancho / 2, -alto / 2, ancho, alto);
        }
        
        ctx.restore();
    }
});

// Bucle infinito para procesar el video
async function procesarVideo() {
    if (deteccionActiva && video.readyState >= 2) {
        await faceMesh.send({image: video});
        requestAnimationFrame(procesarVideo);
    }
}

// Función principal para encender la cámara y abrir el modal
function abrirModal(idProducto) {
    currentProducto = baseDatosProductos.find(p => p.id === idProducto) || baseDatosProductos[0];
    txtModelo.textContent = currentProducto.marca + ' ' + currentProducto.modelo;
    txtPrecio.textContent = 'S/ ' + currentProducto.precio.toFixed(2);
    
    // Resetear el color al abrir
    currentColor = null;
    document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('.color-btn[title="Negro"]')?.classList.add('active'); // Opcional: marcar el negro por defecto

    modal.classList.remove('modal-oculto');
    modal.classList.add('modal-activo');
    
    navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user' } 
    }).then(stream => {
        streamActual = stream;
        video.srcObject = stream;
        document.querySelector('.vto-loading').style.display = 'none';
        
        video.onloadedmetadata = () => { 
            video.play(); 
            deteccionActiva = true; 
            procesarVideo(); 
        };
    }).catch(err => alert("Por favor, permite el acceso a la cámara."));
}

// Escuchar clics en los botones del catálogo y modal
document.body.addEventListener('click', (e) => {
    if (e.target.closest('.btn-probar')) {
        abrirModal(e.target.closest('.btn-probar').getAttribute('data-id'));
    }
    if (e.target.closest('.select-model')) {
        const id = e.target.closest('.select-model').getAttribute('data-id');
        currentProducto = baseDatosProductos.find(p => p.id === id);
        txtModelo.textContent = currentProducto.marca + ' ' + currentProducto.modelo;
        txtPrecio.textContent = 'S/ ' + currentProducto.precio.toFixed(2);
    }
});

// Botón para cerrar la cámara
document.getElementById('cerrar-modal').addEventListener('click', () => {
    modal.classList.remove('modal-activo'); 
    modal.classList.add('modal-oculto');
    deteccionActiva = false;
    
    if (streamActual) streamActual.getTracks().forEach(p => p.stop());
    
    document.querySelector('.vto-loading').style.display = 'block';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
});


// =========================================================
// 4. LÓGICA DEL SELECTOR DE COLORES
// =========================================================
const botonesColor = document.querySelectorAll('.color-btn');

botonesColor.forEach(boton => {
    boton.addEventListener('click', (e) => {
        // Quitar la clase 'active' de todos los botones
        botonesColor.forEach(b => b.classList.remove('active'));
        
        // Poner la clase 'active' al botón clickeado para el feedback visual
        e.target.classList.add('active');
        
        // Obtener el color del botón (usando el style.background del HTML)
        // Usamos getComputedStyle por si el navegador lo transforma a RGB
        currentColor = window.getComputedStyle(e.target).backgroundColor; 
    });
});


// =========================================================
// 5. FUNCIÓN ESTRELLA: TOMAR FOTO
// =========================================================
document.getElementById('btn-tomar-foto').addEventListener('click', () => {
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = canvas.width; 
    snapCanvas.height = canvas.height;
    const snapCtx = snapCanvas.getContext('2d');
    
    snapCtx.translate(snapCanvas.width, 0);
    snapCtx.scale(-1, 1);
    
    snapCtx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);
    snapCtx.drawImage(canvas, 0, 0, snapCanvas.width, snapCanvas.height);
    
    const link = document.createElement('a');
    link.download = `LensGroup_${currentProducto.modelo.replace(/ /g, '_')}.png`;
    link.href = snapCanvas.toDataURL('image/png');
    link.click();
});

// =========================================================
// 6. LÓGICA DEL CARRITO DE COMPRAS Y LOCALSTORAGE
// =========================================================
let carrito = JSON.parse(localStorage.getItem('lensGroupCarrito')) || [];
const iconoCarrito = document.querySelector('.cart-icon');
const toast = document.getElementById('toast-notificacion');

function actualizarContadorCarrito() {
    iconoCarrito.textContent = `🛒 Carrito (${carrito.length})`;
    iconoCarrito.style.transform = 'scale(1.1)';
    setTimeout(() => iconoCarrito.style.transform = 'scale(1)', 200);
}

function mostrarNotificacion(mensaje) {
    if(!toast) return; 
    toast.textContent = mensaje;
    toast.classList.add('mostrar');
    setTimeout(() => toast.classList.remove('mostrar'), 3000);
}

document.getElementById('btn-add-cart').addEventListener('click', () => {
    carrito.push(currentProducto);
    localStorage.setItem('lensGroupCarrito', JSON.stringify(carrito));
    
    actualizarContadorCarrito();
    mostrarNotificacion(`✅ ${currentProducto.marca} ${currentProducto.modelo} añadido al carrito`);
});

actualizarContadorCarrito();