document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const dashboard = document.getElementById('admin-dashboard');
    const unauthorized = document.getElementById('unauthorized-message');

    if (!token) {
        if (unauthorized) unauthorized.style.display = 'block';
        return;
    }

    // Verificar Rol Admin en el cliente
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.rol !== 'admin') {
            if (unauthorized) unauthorized.style.display = 'block';
            return;
        }
    } catch (e) {
        if (unauthorized) unauthorized.style.display = 'block';
        return;
    }

    // Si es admin, mostrar dashboard si existe
    if (dashboard) {
        dashboard.style.display = 'block';
    }

    // Lógica de Pestañas (Tabs)
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-tab');

            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.style.display = 'none');

            btn.classList.add('active');
            document.getElementById(`${target}-section`).style.display = 'block';

            loadData(target);
        });
    });

    const productSearch = document.getElementById('productos-search');
    const clearProductSearch = document.getElementById('productos-search-clear');
    if (productSearch && clearProductSearch) {
        productSearch.addEventListener('input', applyProductSearch);
        clearProductSearch.addEventListener('click', () => {
            productSearch.value = '';
            productSearch.focus();
            applyProductSearch();
        });
    }

    // Lógica de Formulario Admin (Creación/Edición)
    const adminForm = document.getElementById('admin-form');
    if (adminForm) {
        adminForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // Validar tamaño de imágenes en el cliente (Máx. 2MB)
            const fileInputs = adminForm.querySelectorAll('input[type="file"]');
            for (const input of fileInputs) {
                if (input.files) {
                    for (const file of input.files) {
                        if (file.size > 2 * 1024 * 1024) {
                            alert(`La imagen "${file.name}" supera el límite de 2MB permitido.`);
                            return;
                        }
                    }
                }
            }

            // Capturar contenido de Quill si está disponible
            const hiddenDescripcion = document.getElementById('hidden-descripcion');
            const fallbackDescripcion = document.getElementById('fallback-descripcion');

            if (window.quillInstance && hiddenDescripcion) {
                // Si Quill está inicializado, capturar su contenido
                hiddenDescripcion.value = window.quillInstance.root.innerHTML || '';
                console.log('✓ Descripción capturada desde Quill: ', hiddenDescripcion.value.substring(0, 50) + '...');
            } else if (fallbackDescripcion && hiddenDescripcion) {
                // Si se usa el textarea fallback, capturarlo
                hiddenDescripcion.value = fallbackDescripcion.value;
                console.log('✓ Descripción capturada desde fallback textarea');
            }

            const formData = new FormData(adminForm);
            const data = Object.fromEntries(formData.entries());
            const entity = adminForm.getAttribute('data-entity');
            const mode = adminForm.getAttribute('data-mode');
            const id = adminForm.getAttribute('data-id');
            const token = localStorage.getItem('token');

            if (entity === 'usuario') {
                data.suspendido = formData.has('suspendido');
            }

            if (entity === 'producto') {
                const visibleValue = formData.has('visible') ? 'true' : 'false';
                formData.set('visible', visibleValue);
                data.visible = visibleValue;
            }

            if (data.precio === '') {
                data.precio = null;
            }

            let url = `/api/${entity}s`;

            let method = mode === 'edit' ? 'PUT' : 'POST';

            // Ajuste de URLs para entidades especiales
            if (entity === 'usuario') {
                url = id ? `/api/usuarios/${id}` : '/api/admin/usuarios'; // Ajustado para edición de usuario
            } else if (entity === 'modeloproducto') {
                url = '/api/modeloproductos';
            } else if (entity === 'tipoproducto') {
                url = '/api/tipoproductos';
            }

            if (mode === 'edit' && entity !== 'usuario') {
                url += `/${id}`;
            }

            // Si es multipart (con archivos), usar FormData directamente
            let body = JSON.stringify(data);
            let headers = {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            };

            // Posteos y Productos pueden tener imágenes (Usar FormData)
            if (entity === 'posteo' || entity === 'producto') {
                delete headers['Content-Type']; // Dejar que el navegador ponga el boundary
                body = formData;
            }

            try {
                const response = await fetch(url, {
                    method,
                    headers,
                    body
                });

                if (response.status === 401 || response.status === 403) {
                    alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
                    localStorage.removeItem('token');
                    window.location.href = '/login';
                    return;
                }

                if (response.ok) {
                    const isStandaloneProductPage = entity === 'producto' && !document.getElementById('admin-dashboard');
                    if (isStandaloneProductPage) {
                        window.location.href = '/admin';
                        return;
                    }

                    closeModal();
                    // Refresh de tabla según la entidad
                    if (entity === 'usuario') loadData('usuarios');
                    else if (entity === 'modeloproducto') loadData('modelos');
                    else if (entity === 'tipoproducto') loadData('tipos');
                    else loadData(entity + 's'); // Refresh table
                } else {
                    const result = await response.json();
                    alert(result.error || 'Error en la operación');
                }
            } catch (err) {
                console.error(err);
                alert('Error de conexión');
            }
        });
    }

    // Uso standalone del formulario de producto
    const productFormStandalone = document.getElementById('admin-product-form');
    if (productFormStandalone) {
        initializeStandaloneProductForm();

        productFormStandalone.addEventListener('submit', async (e) => {
            e.preventDefault();

            const fileInputs = productFormStandalone.querySelectorAll('input[type="file"]');
            for (const input of fileInputs) {
                if (input.files) {
                    for (const file of input.files) {
                        if (file.size > 2 * 1024 * 1024) {
                            alert(`La imagen "${file.name}" supera el límite de 2MB permitido.`);
                            return;
                        }
                    }
                }
            }

            const hiddenDescripcion = document.getElementById('hidden-descripcion');
            const fallbackDescripcion = document.getElementById('fallback-descripcion');
            if (window.quillInstance && hiddenDescripcion) {
                hiddenDescripcion.value = window.quillInstance.root.innerHTML || '';
            } else if (fallbackDescripcion && hiddenDescripcion) {
                hiddenDescripcion.value = fallbackDescripcion.value;
            }

            const formData = new FormData(productFormStandalone);
            const data = Object.fromEntries(formData.entries());
            const entity = productFormStandalone.getAttribute('data-entity') || 'producto';
            const mode = productFormStandalone.getAttribute('data-mode') || 'create';
            const id = productFormStandalone.getAttribute('data-id');
            const token = localStorage.getItem('token');

            if (entity === 'producto') {
                const visibleValue = formData.has('visible') ? 'true' : 'false';
                formData.set('visible', visibleValue);
                data.visible = visibleValue;
            }

            if (data.precio === '') {
                data.precio = null;
            }

            let url = `/api/${entity}s`;
            let method = mode === 'edit' ? 'PUT' : 'POST';

            if (mode === 'edit') {
                url += `/${id}`;
            }

            delete formData['Content-Type'];
            const body = formData;
            const headers = {
                'Authorization': `Bearer ${token}`
            };

            try {
                const response = await fetch(url, {
                    method,
                    headers,
                    body
                });

                if (response.status === 401 || response.status === 403) {
                    alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
                    localStorage.removeItem('token');
                    window.location.href = '/login';
                    return;
                }

                if (response.ok) {
                    alert(mode === 'edit' ? 'Producto actualizado correctamente.' : 'Producto creado correctamente.');
                    window.location.href = '/admin';
                    return;
                }

                const result = await response.json();
                alert(result.error || 'Error en la operación');
            } catch (err) {
                console.error(err);
                alert('Error de conexión');
            }
        });
    }

    // Lógica para importar stock masivamente
    const formImportarStock = document.getElementById('form-importar-stock');
    if (formImportarStock) {
        formImportarStock.addEventListener('submit', async (e) => {
            e.preventDefault();
            const token = localStorage.getItem('token');
            const fileInput = document.getElementById('archivo-stock');
            if (fileInput.files.length === 0) {
                alert('Por favor selecciona un archivo Excel.');
                return;
            }

            const formData = new FormData();
            formData.append('archivo_stock', fileInput.files[0]);

            try {
                const response = await fetch('/api/admin/productos/importar', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                });

                if (response.status === 401 || response.status === 403) {
                    alert('Sesión expirada o sin permisos.');
                    localStorage.removeItem('token');
                    window.location.href = '/login';
                    return;
                }

                if (response.ok) {
                    const result = await response.json();
                    alert(result.mensaje || 'Stock actualizado correctamente');
                    formImportarStock.reset();
                    loadData('productos'); // Recargar tabla
                } else {
                    const errorMsg = await response.json();
                    alert(errorMsg.error || 'Error al actualizar el stock');
                }
            } catch (err) {
                console.error(err);
                alert('Error de conexión al subir el archivo.');
            }
        });
    }

    // Lógica de formulario de Config. Site
    const formInicio = document.getElementById('form-inicio');
    if (formInicio) {
        formInicio.addEventListener('submit', async (e) => {
            e.preventDefault();
            const token = localStorage.getItem('token');
            const messageDiv = document.getElementById('inicio-message');

            const msgBienvenida = document.getElementById('mensaje-bienvenida-input').value;
            const waNumber = document.getElementById('contact-whatsapp-input').value;
            const waVisible = document.getElementById('contact-whatsapp-visible-input').checked ? 'true' : 'false';
            const igUser = document.getElementById('contact-instagram-input').value;
            const igVisible = document.getElementById('contact-instagram-visible-input').checked ? 'true' : 'false';
            const tgUser = document.getElementById('contact-telegram-input').value;
            const tgVisible = document.getElementById('contact-telegram-visible-input').checked ? 'true' : 'false';
            const ttUser = document.getElementById('contact-tiktok-input').value;
            const ttVisible = document.getElementById('contact-tiktok-visible-input').checked ? 'true' : 'false';
            const fbUser = document.getElementById('contact-facebook-input').value;
            const fbVisible = document.getElementById('contact-facebook-visible-input').checked ? 'true' : 'false';
            const rdUser = document.getElementById('contact-reddit-input').value;
            const rdVisible = document.getElementById('contact-reddit-visible-input').checked ? 'true' : 'false';

            const settings = [
                { clave: 'mensaje_bienvenida', valor: msgBienvenida, descripcion: 'Mensaje de bienvenida en la página principal' },
                { clave: 'contact_whatsapp', valor: waNumber, descripcion: 'Número de WhatsApp de contacto' },
                { clave: 'contact_whatsapp_visible', valor: waVisible, descripcion: 'Visibilidad de WhatsApp en contacto' },
                { clave: 'contact_instagram', valor: igUser, descripcion: 'Nombre de usuario de Instagram de contacto' },
                { clave: 'contact_instagram_visible', valor: igVisible, descripcion: 'Visibilidad de Instagram en contacto' },
                { clave: 'contact_telegram', valor: tgUser, descripcion: 'Nombre de usuario de Telegram de contacto' },
                { clave: 'contact_telegram_visible', valor: tgVisible, descripcion: 'Visibilidad de Telegram en contacto' },
                { clave: 'contact_tiktok', valor: ttUser, descripcion: 'Nombre de usuario de TikTok de contacto' },
                { clave: 'contact_tiktok_visible', valor: ttVisible, descripcion: 'Visibilidad de TikTok en contacto' },
                { clave: 'contact_facebook', valor: fbUser, descripcion: 'Nombre de usuario/página de Facebook de contacto' },
                { clave: 'contact_facebook_visible', valor: fbVisible, descripcion: 'Visibilidad de Facebook en contacto' },
                { clave: 'contact_reddit', valor: rdUser, descripcion: 'Nombre de usuario de Reddit de contacto' },
                { clave: 'contact_reddit_visible', valor: rdVisible, descripcion: 'Visibilidad de Reddit en contacto' }
            ];

            try {
                // Guardar todas las configuraciones en paralelo
                const promises = settings.map(setting =>
                    fetch('/api/configuraciones', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(setting)
                    })
                );

                const responses = await Promise.all(promises);
                const allOk = responses.every(r => r.ok);

                if (responses.some(r => r.status === 401 || r.status === 403)) {
                    alert('Tu sesión ha expirado. Por favor, inicia sesión nuevamente.');
                    localStorage.removeItem('token');
                    window.location.href = '/login';
                    return;
                }

                if (allOk) {
                    messageDiv.textContent = '✓ Configuración guardada correctamente';
                    messageDiv.style.background = '#e8f5e9';
                    messageDiv.style.color = '#2e7d32';
                    messageDiv.style.display = 'block';
                    setTimeout(() => { messageDiv.style.display = 'none'; }, 3000);
                } else {
                    messageDiv.textContent = '✗ Error al guardar algunas configuraciones';
                    messageDiv.style.background = '#ffebee';
                    messageDiv.style.color = '#d32f2f';
                    messageDiv.style.display = 'block';
                }
            } catch (err) {
                console.error(err);
                messageDiv.textContent = '✗ Error de conexión';
                messageDiv.style.background = '#ffebee';
                messageDiv.style.color = '#d32f2f';
                messageDiv.style.display = 'block';
            }
        });

        // Cargar mensaje de bienvenida actual al iniciar
        loadData('inicio');
    }

    // Carga inicial
    loadData('productos');
});

// Función para cargar datos según la pestaña activa
async function loadData(entity) {
    const token = localStorage.getItem('token');

    // Manejo especial para la pestaña de Página de Inicio
    if (entity === 'inicio') {
        try {
            const response = await fetch('/api/configuraciones', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.status === 401 || response.status === 403) {
                alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
                localStorage.removeItem('token');
                window.location.href = '/login';
                return;
            }

            if (response.ok) {
                const configs = await response.json();
                configs.forEach(c => {
                    // Mapear clave con id de input en el formulario de inicio
                    const elId = c.clave.replace(/_/g, '-') + '-input';
                    const el = document.getElementById(elId);
                    if (el) {
                        if (el.type === 'checkbox') {
                            el.checked = c.valor === 'true';
                        } else {
                            el.value = c.valor || '';
                        }
                    }
                });
            }
        } catch (err) {
            console.error('Error cargando configuración de inicio:', err);
        }
        return;
    }

    // Mapeo de nombres de pestaña a endpoints reales de la API
    const apiPathMap = { modelos: 'modeloproductos', tipos: 'tipoproductos' };
    const apiPath = apiPathMap[entity] || entity;
    try {
        const response = await fetch(`/api/${apiPath}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        const data = await response.json();
        renderTable(entity, data);
    } catch (err) {
        console.error(`Error cargando ${entity}:`, err);
    }
}

function renderTable(entity, data) {
    const tbody = document.getElementById(`${entity}-table-body`);
    tbody.innerHTML = '';

    window._itemsCache = window._itemsCache || {};

    data.forEach(item => {
        window._itemsCache[`${entity}_${item.id}`] = item;
        let row = '<tr>';
        if (entity === 'productos') {
            const precioStr = item.precio ? `$${item.precio}` : '-';
            const visibleStr = item.visible ? 'Sí' : 'No';
            const imgPrincipal = item.imagenes && item.imagenes.length > 0
                ? (item.imagenes.find(i => i.es_principal) || item.imagenes[0])
                : null;
            const imgCell = imgPrincipal
                ? `<td style="padding: 0.5rem 1rem;"><img src="${imgPrincipal.url}" alt="${item.nombre}" style="width:48px;height:48px;object-fit:cover;border-radius:6px;border:1px solid var(--glass-border);display:block;"></td>`
                : `<td style="padding: 0.5rem 1rem;"><div style="width:48px;height:48px;border-radius:6px;border:1px dashed var(--glass-border);display:flex;align-items:center;justify-content:center;font-size:1.2rem;color:var(--text-light);">📷</div></td>`;
            row += imgCell;
            row += `<td style="padding: 1rem;">${item.codigo}</td>
                    <td style="padding: 1rem;">${item.nombre}</td>
                    <td style="padding: 1rem;">${item.cantidad}</td>
                    <td style="padding: 1rem;">${precioStr}</td>
                    <td style="padding: 1rem;">${visibleStr}</td>`;
        } else if (entity === 'modelos') {
            const tipoNombre = item.tipo_producto ? item.tipo_producto.nombre : '-';
            row += `<td style="padding: 1rem;">${item.codigo}</td>
                    <td style="padding: 1rem;">${item.nombre}</td>
                    <td style="padding: 1rem;">${item.orden ?? '-'}</td>
                    <td style="padding: 1rem;">${tipoNombre}</td>`;
        } else if (entity === 'tipos') {
            row += `<td style="padding: 1rem;">${item.nombre}</td>
                    <td style="padding: 1rem;">${item.orden ?? '-'}</td>
                    <td style="padding: 1rem;">${item.descripcion || '-'}</td>`;
        } else if (entity === 'eventos') {
            const recurrenciaLabel = {
                ninguna: 'Único',
                diaria: 'Diario',
                semanal: 'Semanal',
                quincenal: 'Quincenal',
                mensual: 'Mensual'
            }[item.recurrencia] || 'Único';
            row += `<td style="padding: 1rem;">${item.tipo}</td>
                    <td style="padding: 1rem;">${recurrenciaLabel}</td>
                    <td style="padding: 1rem;">${new Date(item.fecha_hora).toLocaleDateString()}</td>
                    <td style="padding: 1rem;">${item.lugar}</td>`;
        } else if (entity === 'posteos') {
            const mediaCount = (Array.isArray(item.imagenes) ? item.imagenes.length : 0) + (item.youtube_url ? 1 : 0);
            const mediaLabel = mediaCount > 0 ? `${mediaCount} medio${mediaCount === 1 ? '' : 's'}` : 'Sin medios';
            row += `<td style="padding: 1rem;">${item.titulo}</td>
                    <td style="padding: 1rem;">${new Date(item.createdAt).toLocaleDateString()}</td>
                    <td style="padding: 1rem;">${mediaLabel}</td>`;
        } else if (entity === 'usuarios') {
            row += `<td style="padding: 1rem;">${item.nombreUsuario}</td>
                    <td style="padding: 1rem;">${item.email}</td>
                    <td style="padding: 1rem;">${item.rol}</td>
                    <td style="padding: 1rem;">${item.suspendido ? '<span style="color:red">Suspendido</span>' : '<span style="color:green">Activo</span>'}</td>`;
        }

        const singularMap = {
            productos: 'producto',
            modelos: 'modeloproducto',
            tipos: 'tipoproducto',
            eventos: 'evento',
            posteos: 'posteo',
            usuarios: 'usuario'
        };
        const singularEntity = singularMap[entity] || entity;

        let actions = `
            <td style="padding: 1rem; text-align: right;">
                <button class="btn-action btn-edit" onclick="openModal('${singularEntity}', window._itemsCache['${entity}_${item.id}'])">Editar</button>
                <button class="btn-action btn-delete" onclick="deleteItem('${entity}', ${item.id})">Eliminar</button>
            </td>
        `;

        if (entity === 'productos') {
            actions = `
                <td style="padding: 1rem; text-align: right;">
                    <button class="btn-action btn-edit" onclick="openModal('${singularEntity}', window._itemsCache['${entity}_${item.id}'])">Editar</button>
                    <button class="btn-action btn-duplicate" onclick="duplicateItem('${entity}', ${item.id})" title="Duplicar producto">Duplicar</button>
                    <button class="btn-action" style="background: ${item.visible ? '#ff9800' : '#4caf50'}; color: white;" onclick="toggleVisible(${item.id}, ${item.visible})">${item.visible ? 'Ocultar' : 'Mostrar'}</button>
                    <button class="btn-action btn-delete" onclick="deleteItem('${entity}', ${item.id})">Eliminar</button>
                </td>
            `;
        } else if (entity === 'usuarios') {
            actions = `
                <td style="padding: 1rem; text-align: right;">
                    <button class="btn-action btn-edit" onclick="openModal('${singularEntity}', window._itemsCache['${entity}_${item.id}'])">Editar</button>
                    <button class="btn-action" style="background: ${item.suspendido ? '#4caf50' : '#ff9800'}; color: white;" onclick="toggleUserStatus(${item.id})">${item.suspendido ? 'Activar' : 'Suspender'}</button>
                    <button class="btn-action btn-delete" onclick="deleteItem('${entity}', ${item.id})">Eliminar</button>
                </td>
            `;
        }

        row += actions;


        tbody.innerHTML += row;

        if (entity === 'productos') {
            const renderedRow = tbody.lastElementChild;
            renderedRow.dataset.search = [item.codigo, item.nombre, item.modelo?.nombre]
                .filter(Boolean)
                .join(' ');
        }
    });

    if (entity === 'productos') applyProductSearch();
}

function applyProductSearch() {
    const searchInput = document.getElementById('productos-search');
    const clearButton = document.getElementById('productos-search-clear');
    const emptyMessage = document.getElementById('productos-search-empty');
    const rows = document.querySelectorAll('#productos-table-body tr');
    if (!searchInput || !clearButton || !emptyMessage) return;

    const normalizeText = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const query = normalizeText(searchInput.value.trim());
    let visibleRows = 0;

    rows.forEach(row => {
        const matches = normalizeText(row.dataset.search || '').includes(query);
        row.style.display = matches ? '' : 'none';
        if (matches) visibleRows++;
    });

    clearButton.style.display = query ? 'block' : 'none';
    emptyMessage.style.display = query && visibleRows === 0 ? 'block' : 'none';
}

async function deleteItem(entity, id) {
    if (!confirm('¿Estás seguro de eliminar este elemento?')) return;
    const token = localStorage.getItem('token');
    // Mapeo de nombres de pestaña a endpoints reales de la API
    const apiPathMap = { modelos: 'modeloproductos', tipos: 'tipoproductos' };
    const apiPath = apiPathMap[entity] || entity;
    try {
        const response = await fetch(`/api/${apiPath}/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            loadData(entity);
        } else {
            alert('Error al eliminar');
        }
    } catch (err) {
        console.error(err);
    }
}

async function toggleUserStatus(id) {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`/api/usuarios/${id}/suspender`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            loadData('usuarios');
        }
    } catch (err) {
        console.error(err);
    }
}

async function toggleVisible(id, currentVisible) {
    const token = localStorage.getItem('token');
    const newVisible = !currentVisible;
    try {
        const response = await fetch(`/api/productos/${id}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ visible: newVisible })
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            loadData('productos');
        } else {
            alert('Error al cambiar visibilidad');
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión');
    }
}

async function duplicateItem(entity, id) {
    if (!confirm('¿Estás seguro de duplicar este producto? Se creará una copia con stock 0 y visible=no.')) return;
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`/api/productos/${id}/duplicar`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            const nuevoProducto = await response.json();
            alert(`Producto duplicado exitosamente: ${nuevoProducto.nombre}\nCódigo: ${nuevoProducto.codigo}`);
            loadData('productos');
        } else {
            const error = await response.json();
            alert('Error al duplicar: ' + error.error);
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión');
    }
}

function initializeStandaloneProductForm() {
    const productForm = document.getElementById('admin-product-form');
    if (!productForm) return;

    productForm.setAttribute('data-entity', 'producto');
    productForm.setAttribute('data-mode', productForm.getAttribute('data-mode') || 'create');
    productForm.setAttribute('data-id', productForm.getAttribute('data-id') || '');

    const token = localStorage.getItem('token');
    const modelSelect = document.getElementById('select-modelo');
    if (modelSelect) {
        fetch('/api/modeloproductos', {
            headers: { 'Authorization': `Bearer ${token}` }
        })
            .then(response => response.json())
            .then(modelos => {
                const selectedId = productForm.getAttribute('data-id');
                const selectedValue = productForm.getAttribute('data-modelo-id');
                modelSelect.innerHTML = '<option value="">-- Seleccionar Modelo --</option>';

                modelos.forEach(modelo => {
                    const selected = Number(selectedValue) === modelo.id || (selectedId && Number(selectedId) === modelo.id) ? 'selected' : '';
                    modelSelect.innerHTML += `<option value="${modelo.id}" ${selected}>${modelo.nombre}</option>`;
                });
            })
            .catch(() => {
                modelSelect.innerHTML = '<option value="">Error al cargar modelos</option>';
            });
    }

    if (typeof Quill !== 'undefined') {
        if (window.quillInstance) {
            window.quillInstance = null;
        }

        window.quillInstance = new Quill('#quill-editor', {
            theme: 'snow',
            modules: {
                toolbar: [
                    ['bold', 'italic', 'underline'],
                    ['blockquote', 'code-block'],
                    [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                    [{ 'header': [1, 2, 3, false] }],
                    ['link'],
                    ['clean']
                ]
            }
        });

        const descripcionActual = document.getElementById('hidden-descripcion')?.value || '';
        if (descripcionActual) {
            window.quillInstance.root.innerHTML = descripcionActual;
        }

        const syncToHidden = () => {
            const hiddenField = document.getElementById('hidden-descripcion');
            if (hiddenField) {
                hiddenField.value = window.quillInstance.root.innerHTML || '';
            }
        };

        window.quillInstance.on('text-change', syncToHidden);
        syncToHidden();
    } else {
        const editor = document.getElementById('quill-editor');
        if (editor) {
            const descripcionActual = document.getElementById('hidden-descripcion')?.value || '';
            editor.innerHTML = '<textarea id="fallback-descripcion" name="descripcion" placeholder="Descripción" class="admin-input" style="width: 100%; min-height: 200px;">' + descripcionActual + '</textarea>';
        }
    }
}

// Modal Logic
function openModal(entity, item = null) {
    if (entity === 'producto') {
        const targetUrl = item ? `/admin/productos/${item.id}/editar` : '/admin/productos/nuevo';
        window.location.href = targetUrl;
        return;
    }

    const modal = document.getElementById('admin-modal');
    const fields = document.getElementById('form-fields');
    const title = document.getElementById('modal-title');
    const form = document.getElementById('admin-form');

    form.setAttribute('data-entity', entity);
    form.setAttribute('data-mode', item ? 'edit' : 'create');
    form.setAttribute('data-id', item ? item.id : '');

    title.innerText = item ? `Editar ${entity}` : `Agregar ${entity}`;
    fields.innerHTML = '';

    // Limpiar instancia anterior de Quill si existe
    if (window.quillInstance) {
        window.quillInstance = null;
    }

    if (entity === 'usuario') {
        fields.innerHTML = `
            <input type="text" name="nombre" placeholder="Nombre" required class="admin-input" value="${item ? item.nombre : ''}">
            <input type="text" name="apellido" placeholder="Apellido" required class="admin-input" value="${item ? item.apellido : ''}">
            <input type="text" name="nombreUsuario" placeholder="Username" required class="admin-input" value="${item ? item.nombreUsuario : ''}">
            <input type="email" name="email" placeholder="Email" required class="admin-input" value="${item ? item.email : ''}">
            <input type="password" name="password" placeholder="Password (dejar vacío para mantener)" class="admin-input">
            <select name="rol" class="admin-input">
                <option value="usuario" ${item && item.rol === 'usuario' ? 'selected' : ''}>Usuario</option>
                <option value="admin" ${item && item.rol === 'admin' ? 'selected' : ''}>Administrador</option>
            </select>
            ${item ? `<label><input type="checkbox" name="suspendido" ${item.suspendido ? 'checked' : ''}> Suspendido</label>` : ''}
        `;
    } else if (entity === 'evento') {
        const fecha = item ? new Date(item.fecha_hora).toISOString().slice(0, 16) : '';
        fields.innerHTML = `
            <input type="text" name="tipo" placeholder="Tipo de Evento (ej. Taller, Feria, Encuentro)" required class="admin-input" value="${item ? item.tipo : ''}">
            <select name="recurrencia" class="admin-input">
                <option value="ninguna" ${item && item.recurrencia === 'ninguna' ? 'selected' : ''}>Sin recurrencia</option>
                <option value="diaria" ${item && item.recurrencia === 'diaria' ? 'selected' : ''}>Diaria</option>
                <option value="semanal" ${item && item.recurrencia === 'semanal' ? 'selected' : ''}>Semanal</option>
                <option value="quincenal" ${item && item.recurrencia === 'quincenal' ? 'selected' : ''}>Quincenal</option>
                <option value="mensual" ${item && item.recurrencia === 'mensual' ? 'selected' : ''}>Mensual</option>
            </select>
            <input type="datetime-local" name="fecha_hora" required class="admin-input" value="${fecha}">
            <input type="text" name="lugar" placeholder="Lugar" required class="admin-input" value="${item ? item.lugar : ''}">
            <input type="text" name="googleMapsUrl" placeholder="Enlace / Coordenadas Google Maps (Opcional)" class="admin-input" value="${item ? item.googleMapsUrl || '' : ''}">
            <textarea name="descripcion" placeholder="Descripción del evento" class="admin-input" style="min-height: 100px;">${item ? item.descripcion : ''}</textarea>
       `;
    } else if (entity === 'posteo') {
        const mediaCount = item && Array.isArray(item.imagenes) ? item.imagenes.length : 0;
        fields.innerHTML = `
            <input type="text" name="titulo" placeholder="Título" required class="admin-input" value="${item ? item.titulo : ''}">
            <div id="quill-editor-posteo" style="background: white; border-radius: 8px; border: 1px solid var(--glass-border); min-height: 200px; margin-bottom: 1rem;"></div>
            <input type="hidden" name="texto" id="hidden-texto-posteo" value="${item ? item.texto || '' : ''}">
            <label style="display: block; margin-top: 1rem; font-weight: 600; color: var(--primary-color);">Imágenes del posteo (hasta 3)</label>
            <input type="file" name="imagenes" class="admin-input" multiple accept="image/*">
            <small style="color: var(--text-light); display: block; margin-bottom: 1rem;">${item ? `Actualmente tienes ${mediaCount} imagen${mediaCount === 1 ? '' : 'es'} guardada${mediaCount === 1 ? '' : 's'}. Deja este campo vacío para conservarlas.` : 'Subí hasta 3 imágenes para crear el carrusel.'}</small>
            <label style="display: block; margin-top: 1rem; font-weight: 600; color: var(--primary-color);">Video de YouTube (opcional)</label>
            <input type="url" name="youtube_url" placeholder="https://www.youtube.com/watch?v=..." class="admin-input" value="${item ? item.youtube_url || '' : ''}">
        `;

        // Initialize Quill for posteo description with delay
        setTimeout(() => {
            // Check if Quill is loaded
            if (typeof Quill === 'undefined') {
                console.error('Quill not loaded');
                // Fallback: simple textarea
                const editor = document.getElementById('quill-editor-posteo');
                if (editor) {
                    editor.innerHTML = '<textarea id="fallback-texto-posteo" name="texto" placeholder="Texto del posteo" class="admin-input" style="width: 100%; min-height: 200px;">' +
                        (item && item.texto ? item.texto : '') +
                        '</textarea>';
                }
                return;
            }
            try {
                // Clean previous instance
                const editorDiv = document.getElementById('quill-editor-posteo');
                if (!editorDiv) return;
                if (window.quillPosteo) {
                    window.quillPosteo = null;
                }
                window.quillPosteo = new Quill('#quill-editor-posteo', {
                    theme: 'snow',
                    modules: {
                        toolbar: [
                            ['bold', 'italic', 'underline'],
                            ['blockquote', 'code-block'],
                            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                            [{ 'header': [1, 2, 3, false] }],
                            ['link'],
                            ['clean']
                        ]
                    }
                });
                // Load existing content if editing
                if (item && item.texto) {
                    window.quillPosteo.root.innerHTML = item.texto;
                } else {
                    window.quillPosteo.root.innerHTML = '';
                }
                // Sync to hidden input
                const syncToHidden = () => {
                    const hiddenField = document.getElementById('hidden-texto-posteo');
                    if (hiddenField) {
                        hiddenField.value = window.quillPosteo.root.innerHTML || '';
                    }
                };
                window.quillPosteo.on('text-change', syncToHidden);
                syncToHidden();
            } catch (err) {
                console.error('Error initializing Quill for posteo:', err);
                const editor = document.getElementById('quill-editor-posteo');
                if (editor) {
                    editor.innerHTML = '<textarea id="fallback-texto-posteo" name="texto" placeholder="Texto del posteo" class="admin-input" style="width: 100%; min-height: 200px;">' +
                        (item && item.texto ? item.texto : '') +
                        '</textarea>';
                }
            }
        }, 200);

    } else if (entity === 'producto') {
        const token = localStorage.getItem('token');
        fields.innerHTML = `
            <input type="text" name="nombre" placeholder="Nombre" required class="admin-input" value="${item ? item.nombre : ''}">
            <label style="display: block; margin-bottom: 0.5rem; margin-top: 0.5rem; font-weight: 600; color: var(--primary-color);">Descripción (con formato)</label>
            <div id="quill-editor" style="background: white; border-radius: 8px; border: 1px solid var(--glass-border); min-height: 200px; margin-bottom: 1rem;"></div>
            <input type="hidden" name="descripcion" id="hidden-descripcion" value="">
            <input type="number" name="cantidad" placeholder="Cantidad" required class="admin-input" value="${item ? item.cantidad : ''}">
            <input type="number" name="precio" placeholder="Precio (Opcional)" step="0.01" class="admin-input" value="${item ? item.precio || '' : ''}">
            <label style="display: block; margin-top: 0.5rem;"><input type="checkbox" name="visible" ${item ? (item.visible ? 'checked' : '') : 'checked'}> Visible en catálogo</label>
            <select name="modeloProductoId" required class="admin-input" id="select-modelo">
                <option value="">Cargando modelos...</option>
            </select>
            <label style="display: block; margin-top: 1rem; font-weight: 600; color: var(--primary-color);">Video de YouTube (opcional)</label>
            <input type="url" name="youtube_url" placeholder="https://www.youtube.com/shorts/..." class="admin-input" value="${item ? item.youtube_url || '' : ''}">
            <label style="display: block; margin-top: 1rem; margin-bottom: 0.5rem;">Imágenes (Máx. 7):</label>
            <input type="file" name="imagenes" class="admin-input" multiple accept="image/*">
            <small style="color: var(--text-light); display: block; margin-bottom: 1rem;">Si seleccionas nuevas, se reemplazarán las anteriores. Podés subir hasta 7 imágenes.</small>
        `;

        // Inicializar Quill para la descripción con pequeño delay
        setTimeout(() => {
            // Verificar que Quill esté disponible
            if (typeof Quill === 'undefined') {
                console.error('Quill no cargó correctamente');
                // Fallback: crear un textarea simple
                const editor = document.getElementById('quill-editor');
                if (editor) {
                    editor.innerHTML = '<textarea id="fallback-descripcion" name="descripcion" placeholder="Descripción" class="admin-input" style="width: 100%; min-height: 200px;">' +
                        (item && item.descripcion ? item.descripcion : '') +
                        '</textarea>';
                }
                return;
            }

            try {
                // Destruir instancia anterior si existe
                const editorDiv = document.getElementById('quill-editor');
                if (!editorDiv) return;

                // Limpiar cualquier editor anterior
                if (window.quillInstance) {
                    window.quillInstance = null;
                }

                window.quillInstance = new Quill('#quill-editor', {
                    theme: 'snow',
                    modules: {
                        toolbar: [
                            ['bold', 'italic', 'underline'],
                            ['blockquote', 'code-block'],
                            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                            [{ 'header': [1, 2, 3, false] }],
                            ['link'],
                            ['clean']
                        ]
                    }
                });

                // Cargar contenido anterior si es edición
                if (item && item.descripcion) {
                    window.quillInstance.root.innerHTML = item.descripcion;
                } else {
                    window.quillInstance.root.innerHTML = '';
                }

                // Sincronizar con el campo oculto
                const syncToHidden = () => {
                    const hiddenField = document.getElementById('hidden-descripcion');
                    if (hiddenField) {
                        hiddenField.value = window.quillInstance.root.innerHTML || '';
                    }
                };

                // Guardar en el campo oculto al escribir
                window.quillInstance.on('text-change', syncToHidden);

                // Sincronizar inicial
                syncToHidden();

                console.log('✓ Quill inicializado correctamente');
            } catch (err) {
                console.error('Error al inicializar Quill:', err);
                // Si falla, mostrar textarea alternativo
                const editor = document.getElementById('quill-editor');
                if (editor) {
                    editor.innerHTML = '<textarea id="fallback-descripcion" name="descripcion" placeholder="Descripción" class="admin-input" style="width: 100%; min-height: 200px;">' +
                        (item && item.descripcion ? item.descripcion : '') +
                        '</textarea>';
                }
            }
        }, 200);

        fetch('/api/modeloproductos', { headers: { 'Authorization': `Bearer ${token}` } })
            .then(r => r.json())
            .then(modelos => {
                const sel = document.getElementById('select-modelo');
                sel.innerHTML = '<option value="">-- Seleccionar Modelo --</option>';
                modelos.forEach(m => {
                    const selected = item && item.modeloProductoId === m.id ? 'selected' : '';
                    sel.innerHTML += `<option value="${m.id}" ${selected}>${m.nombre}</option>`;
                });
            })
            .catch(() => {
                document.getElementById('select-modelo').innerHTML = '<option value="">Error al cargar modelos</option>';
            });

        // Mostrar imágenes actuales si es edición
        if (item && item.imagenes && item.imagenes.length > 0) {
            const imgContainer = document.createElement('div');
            imgContainer.style.marginTop = '1rem';
            imgContainer.innerHTML = '<label style="display: block; margin-bottom: 0.5rem;">Imágenes actuales:</label>';
            const gallery = document.createElement('div');
            gallery.style.display = 'flex';
            gallery.style.gap = '10px';
            gallery.style.flexWrap = 'wrap';

            item.imagenes.forEach(img => {
                const imgDiv = document.createElement('div');
                imgDiv.style.position = 'relative';
                imgDiv.style.width = '80px';
                imgDiv.style.height = '80px';
                imgDiv.style.borderRadius = '8px';
                imgDiv.style.overflow = 'hidden';
                imgDiv.style.border = img.es_principal ? '3px solid var(--accent-color)' : '1px solid var(--glass-border)';

                imgDiv.innerHTML = `
                    <img src="${img.url}" style="width: 100%; height: 100%; object-fit: cover;">
                    <button type="button" onclick="deleteProductImage(${img.id}, ${item.id})" title="Eliminar imagen" style="position: absolute; top: 4px; left: 4px; width: 18px; height: 18px; border: none; border-radius: 50%; background: rgba(220, 53, 69, 0.9); color: white; font-size: 12px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; line-height: 1;">×</button>
                    ${img.es_principal ?
                        '<span style="position: absolute; top: 2px; right: 2px; background: var(--accent-color); color: white; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; font-size: 10px;">★</span>' :
                        `<button type="button" onclick="setPrincipalImage(${img.id}, ${item.id})" style="position: absolute; bottom: 2px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.5); color: white; border: none; border-radius: 4px; padding: 2px 5px; font-size: 8px; cursor: pointer;">Principal</button>`
                    }
                `;
                gallery.appendChild(imgDiv);
            });
            imgContainer.appendChild(gallery);
            fields.appendChild(imgContainer);
        }
    } else if (entity === 'tipoproducto') {
        fields.innerHTML = `
            <input type="text" name="nombre" placeholder="Nombre del Tipo" required class="admin-input" value="${item ? item.nombre : ''}">
            <input type="number" name="orden" placeholder="Orden" class="admin-input" value="${item ? item.orden : 0}" min="0">
            <textarea name="descripcion" placeholder="Descripción" class="admin-input">${item ? item.descripcion || '' : ''}</textarea>
        `;
    } else if (entity === 'modeloproducto') {
        const token = localStorage.getItem('token');
        fields.innerHTML = `
            <input type="text" name="nombre" placeholder="Nombre" required class="admin-input" value="${item ? item.nombre : ''}">
            <input type="number" name="orden" placeholder="Orden" class="admin-input" value="${item ? item.orden : 0}" min="0">
            <textarea name="descripcion" placeholder="Descripción" class="admin-input">${item ? item.descripcion || '' : ''}</textarea>
            <select name="tipoProductoId" required class="admin-input" id="select-tipo">
                <option value="">Cargando tipos...</option>
            </select>
        `;
        fetch('/api/tipoproductos', { headers: { 'Authorization': `Bearer ${token}` } })
            .then(r => r.json())
            .then(tipos => {
                const sel = document.getElementById('select-tipo');
                sel.innerHTML = '<option value="">-- Seleccionar Tipo --</option>';
                tipos.forEach(t => {
                    const selected = item && item.tipoProductoId === t.id ? 'selected' : '';
                    sel.innerHTML += `<option value="${t.id}" ${selected}>${t.nombre}</option>`;
                });
            })
            .catch(() => {
                document.getElementById('select-tipo').innerHTML = '<option value="">Error al cargar tipos</option>';
            });
    }

    modal.style.display = 'flex';
}


function closeModal() {
    const modal = document.getElementById('admin-modal');
    if (modal) {
        modal.style.display = 'none';
    }
}

async function setPrincipalImage(imageId, productoId) {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`/api/imagenes/${imageId}/principal`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            if (document.getElementById('admin-product-form')) {
                window.location.reload();
                return;
            }

            closeModal();
            if (typeof loadData === 'function') {
                loadData('productos');
            }
        } else {
            alert('Error al establecer imagen principal');
        }
    } catch (err) {
        console.error(err);
    }
}

async function deleteProductImage(imageId, productoId) {
    const token = localStorage.getItem('token');

    if (!confirm('¿Querés eliminar esta imagen del producto?')) {
        return;
    }

    try {
        const response = await fetch(`/api/imagenes/${imageId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Tu sesión ha expirado o no tienes permisos. Por favor, vuelve a iniciar sesión.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            if (document.getElementById('admin-product-form')) {
                window.location.reload();
                return;
            }

            closeModal();
            if (typeof loadData === 'function') {
                loadData('productos');
            }
            return;
        }

        const result = await response.json();
        alert(result.error || 'Error al eliminar la imagen');
    } catch (err) {
        console.error(err);
        alert('No se pudo eliminar la imagen');
    }
}

async function descargarStock() {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch('/api/admin/productos/exportar', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Sesión expirada o sin permisos.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            return;
        }

        if (response.ok) {
            // Manejar la descarga del blob
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = 'stock_filomena.xlsx';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } else {
            alert('Error al descargar el stock');
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión al descargar el archivo.');
    }
}

async function descargarCatalogo() {
    const token = localStorage.getItem('token');
    const statusEl = document.getElementById('catalogo-status');

    try {
        // Mostrar estado de descarga
        statusEl.textContent = '📦 Preparando descarga...';
        statusEl.style.display = 'flex';

        const response = await fetch('/api/admin/catalogo/exportar-zip', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) {
            alert('Sesión expirada o sin permisos.');
            localStorage.removeItem('token');
            window.location.href = '/login';
            statusEl.style.display = 'none';
            return;
        }

        if (response.ok) {
            // Manejar la descarga del blob
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = 'catalogo-filomena.zip';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            statusEl.textContent = '✅ Descarga completada';
            statusEl.style.color = '#2e7d32';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 3000);
        } else {
            alert('Error al descargar el catálogo');
            statusEl.textContent = '❌ Error en la descarga';
            statusEl.style.color = '#c62828';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 3000);
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión al descargar el archivo.');
        statusEl.textContent = '❌ Error de conexión';
        statusEl.style.color = '#c62828';
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, 3000);
    }
}

// Global scope for onclick
window.deleteItem = deleteItem;
window.toggleUserStatus = toggleUserStatus;
window.openModal = openModal;
window.closeModal = closeModal;
window.setPrincipalImage = setPrincipalImage;
window.deleteProductImage = deleteProductImage;
window.descargarStock = descargarStock;
window.descargarCatalogo = descargarCatalogo;
window.duplicateItem = duplicateItem;