    const botones = document.querySelectorAll('.dropbtn');
    const paneles = document.querySelectorAll('.mega-panel');
    const enlacesPanel = document.querySelectorAll('.mega-panel-inner a');
    const buscador = document.getElementById('buscador');

    // 1. Abrir y cerrar menús desplegables (igual en todas las páginas)
    botones.forEach(boton => {
    boton.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetId = boton.getAttribute('data-target');
        const panelObjetivo = document.getElementById(targetId);

        if (!panelObjetivo) return;

        const yaEstabaAbierto = panelObjetivo.classList.contains('open');

        // Cierra todos los paneles y quita la línea azul de los botones
        paneles.forEach(p => p.classList.remove('open'));
        botones.forEach(b => b.classList.remove('active'));

        // Abre el panel seleccionado si estaba cerrado
        if (!yaEstabaAbierto) {
        panelObjetivo.classList.add('open');
        boton.classList.add('active');
        }
    });
    });

    // Evita que hacer clic dentro del panel desplegado lo cierre
    paneles.forEach(panel => {
    panel.addEventListener('click', e => e.stopPropagation());
    });

    // Cierra el menú al hacer clic fuera
    window.addEventListener('click', () => {
    paneles.forEach(p => p.classList.remove('open'));
    botones.forEach(b => b.classList.remove('active'));
    });

    // 2. Mantener color gris plateado en la opción seleccionada
    enlacesPanel.forEach(enlace => {
    enlace.addEventListener('click', () => {
        enlacesPanel.forEach(a => a.classList.remove('active'));
        enlace.classList.add('active');
    });
    });

    window.addEventListener('DOMContentLoaded', () => {
    const urlActual = window.location.pathname;
    enlacesPanel.forEach(enlace => {
        const hrefLimpio = enlace.getAttribute('href').replace('../', '').replace('CAPITULOS/', '');
        if (urlActual.endsWith(hrefLimpio)) {
        enlace.classList.add('active');
        }
    });
    });

    // 3. Buscador de documentos y contenido de la página
    if (buscador) {
    const normalizar = texto => texto
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es');

    const contenedorResultados = document.createElement('section');
    contenedorResultados.className = 'resultados-busqueda';
    contenedorResultados.setAttribute('aria-live', 'polite');
    contenedorResultados.hidden = true;
    buscador.insertAdjacentElement('afterend', contenedorResultados);

    const fichas = [...document.querySelectorAll('.ficha')];
    const extraerPagina = async url => {
        try {
            const respuesta = await fetch(url);
            if (!respuesta.ok) return null;
            const html = await respuesta.text();
            const pagina = new DOMParser().parseFromString(html, 'text/html');
            const titulo = pagina.querySelector('h1')?.textContent.trim()
                || pagina.title
                || url.split('/').pop();
            const contenido = pagina.querySelector('main')?.textContent
                || pagina.body?.textContent
                || '';
            const enlaces = [...pagina.querySelectorAll('a[href]')]
                .map(enlace => new URL(enlace.getAttribute('href'), url))
                .filter(enlace => enlace.origin === window.location.origin
                    && /(?:DOCUMENTOS|CAPITULOS)\//i.test(enlace.pathname));
            return { url, titulo, texto: normalizar(`${titulo} ${contenido}`), enlaces };
        } catch {
            // file:// puede impedir la lectura automática de otras páginas.
            return null;
        }
    };

    const indexarEnlaces = async enlaces => {
        const porVisitar = [...new Set(enlaces.map(enlace => enlace.href).filter(Boolean))];
        const visitadas = new Set();
        const paginasIndexadas = [];

        // Descubre páginas relacionadas por sus enlaces para incluir documentos
        // nuevos que se agreguen a las páginas de capítulos.
        while (porVisitar.length && visitadas.size < 300) {
            const lote = porVisitar.splice(0, 20).filter(url => !visitadas.has(url));
            if (!lote.length) break;
            lote.forEach(url => visitadas.add(url));
            const paginas = await Promise.all(lote.map(extraerPagina));
            paginas.filter(Boolean).forEach(pagina => {
                paginasIndexadas.push(pagina);
                pagina.enlaces.forEach(enlace => {
                    if (!visitadas.has(enlace.href)) porVisitar.push(enlace.href);
                });
            });
        }
        return paginasIndexadas;
    };

    const pintarResultados = (consulta, coincidencias) => {
        contenedorResultados.replaceChildren();
        const titulo = document.createElement('h2');
        titulo.textContent = coincidencias.length
            ? `Resultados para “${consulta}” (${coincidencias.length})`
            : `No se encontraron resultados para “${consulta}”`;
        contenedorResultados.append(titulo);

        coincidencias.forEach(resultado => {
            const enlace = document.createElement('a');
            enlace.className = 'resultado-busqueda';
            enlace.href = resultado.url;
            const nombre = document.createElement('strong');
            nombre.textContent = resultado.titulo;
            enlace.append(nombre);
            if (resultado.resumen) {
                const resumen = document.createElement('span');
                resumen.textContent = resultado.resumen;
                enlace.append(resumen);
            }
            contenedorResultados.append(enlace);
        });
        contenedorResultados.hidden = false;
    };

    const buscar = async () => {
        const consultaOriginal = buscador.value.trim();
        const consulta = normalizar(consultaOriginal);
        if (!consulta) {
            contenedorResultados.hidden = true;
            fichas.forEach(ficha => { ficha.style.display = ''; });
            return;
        }

        const palabras = consulta.split(/\s+/).filter(Boolean);
        const coincidenciasFicha = fichas.filter(ficha => {
            const texto = normalizar(ficha.textContent);
            return palabras.every(palabra => texto.includes(palabra));
        });

        const enlaces = [
            ...fichas.map(ficha => ({
                href: ficha.href,
                texto: ficha.textContent.trim(),
                titulo: ficha.querySelector('h3')?.textContent.trim() || ficha.textContent.trim()
            })),
            ...document.querySelectorAll('.mega-panel-inner a[href]')
        ];
        const indice = await indexarEnlaces(enlaces);
        const resultados = new Map();

        coincidenciasFicha.forEach(ficha => resultados.set(ficha.href, {
            url: ficha.href,
            titulo: ficha.querySelector('h3')?.textContent.trim() || ficha.textContent.trim(),
            resumen: ficha.querySelector('p')?.textContent.trim() || ''
        }));

        indice.filter(pagina => palabras.every(palabra => pagina.texto.includes(palabra)))
            .forEach(pagina => resultados.set(pagina.url, {
                url: pagina.url,
                titulo: pagina.titulo,
                resumen: ''
            }));

        pintarResultados(consultaOriginal, [...resultados.values()]);
    };

    let temporizador;
    buscador.addEventListener('input', () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(buscar, 250);
    });
    }
