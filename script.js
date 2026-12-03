const CONFIG = {
    breakpoints: { mobile: 1024, shortSliderHeight: 380 },
    selectors: {
        wrapper: '#wrapper',
        menu: '#menu',
        lingua: '#lingua',
        slider: '#slider',
        contentPage: '.content-page',
        slides: '.slides',
        slideImages: '.slide-frame',
        slideCounter: '#slide_counter',
        pivaPolicy: '#piva_policy',
        contatti: '#contatti',
        topbar: '#topbar',
        customCursor: '.custom-cursor',
        navArrowUp: '.nav-arrow.up',
        navArrowDown: '.nav-arrow.down'
    }
};

class LayoutManager {
    constructor() {
        this.els = {
            wrapper: document.querySelector(CONFIG.selectors.wrapper),
            menu: document.querySelector(CONFIG.selectors.menu),
            lingua: document.querySelector(CONFIG.selectors.lingua),
            slider: document.querySelector(CONFIG.selectors.slider),
            contentPage: document.querySelector(CONFIG.selectors.contentPage),
            piva: document.querySelector(CONFIG.selectors.pivaPolicy),
            contatti: document.querySelector(CONFIG.selectors.contatti)
        };
        this.heightCheckTarget = this.els.slider || this.els.contentPage;
        this.init();
    }

    init() {
        this.handleResize();
        this.setupActiveLink();
        window.addEventListener('resize', () => this.handleResize());
        window.addEventListener('load', () => this.handleResize());
        if (this.heightCheckTarget && 'ResizeObserver' in window) {
            new ResizeObserver(() => this.checkHeightConstraint()).observe(this.heightCheckTarget);
        }
    }

    handleResize() {
        if (!this.els.wrapper) return;
        const isMobile = window.innerWidth <= CONFIG.breakpoints.mobile;

        if (isMobile) this.setupMobileLayout();
        else this.restoreDesktopLayout();
        this.checkHeightConstraint();
    }

    setupMobileLayout() {
        if (!this.els.wrapper || !this.els.menu || !this.els.lingua || !this.els.piva) return;
        if (document.querySelector(CONFIG.selectors.topbar)) return;

        const topbar = document.createElement('div');
        topbar.id = 'topbar';
        topbar.appendChild(this.els.lingua);
        topbar.appendChild(this.els.menu);
        this.els.wrapper.insertBefore(topbar, this.els.wrapper.firstChild);

        if (this.els.contatti) this.els.piva.insertBefore(this.els.contatti, this.els.piva.firstChild);

        if (this.els.slider) {
            const isEnglish = document.documentElement.lang === 'en';
            const arrowUp = document.createElement('button');
            arrowUp.className = 'nav-arrow up';
            arrowUp.innerHTML = '<span aria-hidden="true"></span>';
            arrowUp.setAttribute('aria-label', isEnglish ? 'Previous slide' : 'Slide precedente');

            const arrowDown = document.createElement('button');
            arrowDown.className = 'nav-arrow down';
            arrowDown.innerHTML = '<span aria-hidden="true"></span>';
            arrowDown.setAttribute('aria-label', isEnglish ? 'Next slide' : 'Slide successiva');

            this.els.wrapper.appendChild(arrowUp);
            this.els.wrapper.appendChild(this.els.slider);
            this.els.wrapper.appendChild(arrowDown);
        }
        this.els.wrapper.appendChild(this.els.piva);
    }

    restoreDesktopLayout() {
        if (!this.els.wrapper || !this.els.menu || !this.els.lingua || !this.els.piva) return;
        const topbar = document.querySelector(CONFIG.selectors.topbar);
        if (!topbar) return;

        this.els.wrapper.querySelectorAll('.nav-arrow').forEach(arrow => arrow.remove());
        this.els.wrapper.insertBefore(this.els.menu, this.els.wrapper.firstChild);
        this.els.menu.appendChild(this.els.piva);

        const menuInner = this.els.menu.firstElementChild;
        if (menuInner) {
            const counter = document.querySelector(CONFIG.selectors.slideCounter);
            if (counter && counter.parentNode === menuInner) menuInner.insertBefore(this.els.lingua, counter.nextSibling);
            else menuInner.appendChild(this.els.lingua);
            if (this.els.contatti) menuInner.appendChild(this.els.contatti);
        }
        topbar.remove();
    }

    setupActiveLink() {
        if (!this.els.menu) return;
        const normalize = path => path.replace(/\/+$/, '') || '/';
        const current = normalize(window.location.pathname);
        this.els.menu.querySelectorAll('#voci_menu a').forEach(link => {
            const active = current === normalize(new URL(link.href).pathname);
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
    }

    checkHeightConstraint() {
        if (!this.els.slider) return;
        const availableHeight = window.innerHeight - 180;
        document.body.classList.toggle('scroll-mode', availableHeight < CONFIG.breakpoints.shortSliderHeight);
    }
}

class DirectionalCursorPixels {
    constructor(cursor) {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'directional-pixels';
        this.canvas.setAttribute('aria-hidden', 'true');
        cursor.append(this.canvas);

        this.sample = document.createElement('canvas');
        this.backdrop = this.sample.getContext('2d', { willReadFrequently: true });
        this.paint = this.canvas.getContext('2d');
        const css = getComputedStyle(cursor);
        const rgb = name => css.getPropertyValue(name).trim().slice(1).match(/../g).map(hex => parseInt(hex, 16));
        this.ink = rgb('--ink');
        this.paper = rgb('--paper');
        this.linear = Float32Array.from({ length: 256 }, (_, n) => {
            const c = n / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        this.blocked = new WeakMap();
    }

    draw(x, y, isLeft) {
        if (!this.backdrop || !this.paint) return false;
        const density = Math.min(3, window.devicePixelRatio || 1);
        const width = Math.round(20 * density);
        const height = Math.round(14 * density);
        if (!this.output || this.canvas.width !== width || this.canvas.height !== height) {
            this.resize(width, height);
        }

        const { padding, pitch, sampleHeight } = this;
        const scaleX = width / 20;
        const scaleY = height / 14;
        const left = x + (isLeft ? -2 : 2) - 10 - padding / scaleX;
        const top = y - 7 - padding / scaleY;
        this.backdrop.clearRect(0, 0, pitch, sampleHeight);

        // A slide boundary may pass through the capsule while the gallery animates.
        const frames = new Set([0.5, pitch / 2, pitch - 0.5].map(offset =>
            document.elementFromPoint(left + offset / scaleX, y)?.closest(CONFIG.selectors.slideImages)));
        for (const frame of frames) {
            if (frame) this.sampleFrame(frame, left, top, scaleX, scaleY);
        }

        const { data } = this.output;
        const bounds = this.backdrop.getImageData(0, 0, pitch, sampleHeight).data;
        this.filterHorizontally(bounds);
        const dotX = isLeft ? 4 : 16;
        for (let row = 0, i = 0; row < height; row++) {
            for (let col = 0; col < width; col++, i += 4) {
                const index = (row + padding) * pitch + col + padding;
                const coverage = bounds[index * 4 + 3] / 255;
                const tone = this.paperWeight(this.capsuleLuminance(index)) * coverage;
                // The dot uses the original sample, with its own crisp edges.
                const dotTone = this.paperWeight(this.luma[index]) * coverage;
                const radius = Math.hypot((col + 0.5) * 20 / width - dotX, (row + 0.5) * 14 / height - 7);
                const dot = Math.max(0, Math.min(1, 0.5 + (2 - radius) * density));
                const capsule = (1 - dot) * 0.85;
                const opacity = capsule + dot;
                const paper = (capsule * tone + dot * (1 - dotTone)) / opacity;
                for (let channel = 0; channel < 3; channel++) {
                    data[i + channel] = Math.round(this.ink[channel] + paper * (this.paper[channel] - this.ink[channel]));
                }
                data[i + 3] = Math.round(255 * opacity);
            }
        }
        this.paint.putImageData(this.output, 0, 0);
        return true;
    }

    resize(width, height) {
        this.canvas.width = width;
        this.canvas.height = height;
        this.output = this.paint.createImageData(width, height);

        // The radius is expressed in CSS pixels, independent of display density.
        const sigma = 2.1 * width / 20;
        const radius = this.padding = Math.ceil(3 * sigma);
        const pitch = this.sample.width = width + 2 * radius;
        const sampleHeight = this.sample.height = height + 2 * radius;
        this.pitch = pitch;
        this.sampleHeight = sampleHeight;
        this.kernel = Float32Array.from({ length: 2 * radius + 1 }, (_, i) =>
            Math.exp(-0.5 * ((i - radius) / sigma) ** 2));

        const size = pitch * sampleHeight;
        this.luma = new Float32Array(size);
        this.coverage = new Float32Array(size);
        this.horizontalLuma = new Float32Array(size);
        this.horizontalCoverage = new Float32Array(size);
    }

    filterHorizontally(bounds) {
        const { luma, coverage, horizontalLuma, horizontalCoverage, pitch, padding, kernel } = this;
        for (let index = 0, i = 0; index < luma.length; index++, i += 4) {
            luma[index] = 0.2126 * this.linear[bounds[i]] + 0.7152 * this.linear[bounds[i + 1]]
                + 0.0722 * this.linear[bounds[i + 2]];
            coverage[index] = bounds[i + 3] / 255;
        }

        // Alpha weighting keeps the gallery margins out of the luminance average.
        for (let y = 0; y < this.sampleHeight; y++) {
            for (let x = padding; x < pitch - padding; x++) {
                const index = y * pitch + x;
                let luminance = 0;
                let weight = 0;
                for (let tap = 0; tap < kernel.length; tap++) {
                    const neighbour = index + tap - padding;
                    const contribution = kernel[tap] * coverage[neighbour];
                    luminance += contribution * luma[neighbour];
                    weight += contribution;
                }
                horizontalLuma[index] = luminance;
                horizontalCoverage[index] = weight;
            }
        }
    }

    capsuleLuminance(index) {
        const { pitch, padding, kernel, horizontalLuma, horizontalCoverage } = this;
        let luminance = 0;
        let weight = 0;
        for (let tap = 0; tap < kernel.length; tap++) {
            const neighbour = index + (tap - padding) * pitch;
            luminance += kernel[tap] * horizontalLuma[neighbour];
            weight += kernel[tap] * horizontalCoverage[neighbour];
        }
        return weight ? luminance / weight : 0;
    }

    paperWeight(value) {
        const light = Math.max(0, Math.min(1, (value - 0.26) / 0.11));
        return 1 - light * light * (3 - 2 * light);
    }

    sampleFrame(frame, left, top, scaleX, scaleY) {
        const image = frame.querySelector('img');
        if (!image?.complete || !image.naturalWidth || this.blocked.get(image) === image.currentSrc) return;
        const source = this.previewSource ? this.previewSource(image) : image;
        if (!source?.complete || !source.naturalWidth) return;

        const box = image.getBoundingClientRect();
        const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;
        const photoX = box.left + (box.width - width) / 2;
        const photoY = box.top + (box.height - height) / 2;
        const viewport = frame.closest(CONFIG.selectors.slider).getBoundingClientRect();
        const x = Math.max(left, viewport.left, photoX);
        const y = Math.max(top, viewport.top, photoY);
        const w = Math.min(left + this.pitch / scaleX, viewport.right, photoX + width) - x;
        const h = Math.min(top + this.sampleHeight / scaleY, viewport.bottom, photoY + height) - y;
        if (w <= 0 || h <= 0) return;

        const ratioX = source.naturalWidth / width;
        const ratioY = source.naturalHeight / height;
        try {
            this.backdrop.drawImage(source, (x - photoX) * ratioX, (y - photoY) * ratioY, w * ratioX, h * ratioY,
                (x - left) * scaleX, (y - top) * scaleY, w * scaleX, h * scaleY);
            // Probe each source only once. A blocked canvas becomes readable again after a reset.
            if (this.verifiedSource !== source) {
                this.backdrop.getImageData(0, 0, 1, 1);
                this.verifiedSource = source;
            }
        } catch {
            this.blocked.set(image, image.currentSrc);
            this.sample.width = this.sample.width;
        }
    }
}

class CursorManager {
    constructor() {
        this.cursor = document.querySelector(CONFIG.selectors.customCursor);
        if (this.cursor) this.init();
    }

    init() {
        document.addEventListener('mousemove', event => this.moveCursor(event));
        document.querySelectorAll('a, button').forEach(element => {
            element.addEventListener('mouseenter', () => this.activate());
            element.addEventListener('mouseleave', () => this.deactivate());
        });
    }

    moveCursor(event) {
        if (window.innerWidth <= CONFIG.breakpoints.mobile || !window.matchMedia('(pointer: fine)').matches) {
            this.cursor.style.display = 'none';
            return;
        }
        this.cursor.style.display = 'block';
        this.cursor.style.left = `${event.clientX}px`;
        this.cursor.style.top = `${event.clientY}px`;
        this.pointer = { x: event.clientX, y: event.clientY };
        this.refreshBackdrop();
    }
    activate() { if (window.innerWidth > CONFIG.breakpoints.mobile) this.cursor.classList.add('active'); }
    deactivate() { if (window.innerWidth > CONFIG.breakpoints.mobile) this.cursor.classList.remove('active'); }
    setDirectional(type) {
        const direction = window.innerWidth > CONFIG.breakpoints.mobile ? type : null;
        this.cursor.classList.toggle('directional', Boolean(direction));
        this.cursor.classList.toggle('left', direction === 'left');
        this.cursor.classList.toggle('right', direction === 'right');
        if (!direction) this.cursor.classList.remove('pixel-adapted');
    }

    refreshBackdrop() {
        if (this.backdropFrame || !this.pointer || !this.cursor?.classList.contains('directional')
            || window.innerWidth <= CONFIG.breakpoints.mobile || !window.matchMedia('(pointer: fine)').matches
            || document.body.classList.contains('scroll-mode')) return;

        this.backdropFrame = requestAnimationFrame(() => {
            this.backdropFrame = 0;
            if (!this.cursor.classList.contains('directional')) return;
            const { x, y } = this.pointer;
            this.pixels ??= new DirectionalCursorPixels(this.cursor);
            this.cursor.classList.toggle('pixel-adapted', this.pixels.draw(x, y, this.cursor.classList.contains('left')));
            if (this.slidesMoving) this.refreshBackdrop();
        });
    }
}

class SliderManager {
    constructor(cursorManager) {
        this.slider = document.querySelector(CONFIG.selectors.slider);
        if (!this.slider) return;
        this.slidesContainer = this.slider.querySelector(CONFIG.selectors.slides);
        this.slides = [...this.slider.querySelectorAll(CONFIG.selectors.slideImages)];
        this.counter = document.querySelector(CONFIG.selectors.slideCounter);
        this.cursorManager = cursorManager;
        this.currentIndex = 0;
        this.totalSlides = this.slides.length;
        this.isDragging = false;
        this.startX = 0;
        this.isClick = true;
        this.touchStartVals = { x: 0, y: 0 };
        this.wheelAccumulator = 0;
        this.wheelGestureLocked = false;
        this.wheelResetTimeout = null;
        this.navUp = null;
        this.navDown = null;
        this.init();
    }

    init() {
        this.slider.addEventListener('mouseenter', event => this.updateCursorDirection(event));
        this.slider.addEventListener('mousemove', event => this.handleMouseMove(event));
        this.slider.addEventListener('mouseleave', () => this.handleMouseLeave());
        this.slider.addEventListener('load', event => {
            if (event.target instanceof HTMLImageElement) this.cursorManager.refreshBackdrop();
        }, true);
        this.slidesContainer?.addEventListener('transitionrun', event => {
            if (event.target !== this.slidesContainer || event.propertyName !== 'transform') return;
            this.cursorManager.slidesMoving = true;
            this.cursorManager.refreshBackdrop();
        });
        for (const name of ['transitionend', 'transitioncancel']) {
            this.slidesContainer?.addEventListener(name, event => {
                if (event.target !== this.slidesContainer || event.propertyName !== 'transform') return;
                this.cursorManager.slidesMoving = false;
                this.cursorManager.refreshBackdrop();
            });
        }
        this.slider.addEventListener('mousedown', event => this.handleMouseDown(event));
        document.addEventListener('mouseup', event => this.handleMouseUp(event));
        this.slider.addEventListener('click', event => this.handleClick(event));
        this.slider.addEventListener('touchstart', event => this.handleTouchStart(event), { passive: true });
        this.slider.addEventListener('touchend', event => this.handleTouchEnd(event));
        document.addEventListener('keydown', event => this.handleKey(event));
        document.addEventListener('wheel', event => this.handleWheel(event), { passive: false });
        window.addEventListener('resize', () => { this.refreshArrows(); this.update(); });
        this.refreshArrows();
        this.update();
        this.preloadAdjacent();
    }

    refreshArrows() {
        this.navUp = document.querySelector(CONFIG.selectors.navArrowUp);
        this.navDown = document.querySelector(CONFIG.selectors.navArrowDown);
        if (this.navUp && !this.navUp.dataset.listener) {
            this.navUp.addEventListener('click', () => this.prev());
            this.navUp.dataset.listener = 'true';
        }
        if (this.navDown && !this.navDown.dataset.listener) {
            this.navDown.addEventListener('click', () => this.next());
            this.navDown.dataset.listener = 'true';
        }
    }

    isScrollMode() { return document.body.classList.contains('scroll-mode'); }
    isInteractiveTarget(target) {
        return Boolean(target?.closest?.('a, button, input, textarea, select, option, [contenteditable="true"]'));
    }
    next() { if (!this.isScrollMode() && this.currentIndex < this.totalSlides - 1) { this.currentIndex++; this.update(); this.preloadAdjacent(); } }
    prev() { if (!this.isScrollMode() && this.currentIndex > 0) { this.currentIndex--; this.update(); this.preloadAdjacent(); } }

    update() {
        if (!this.isScrollMode()) {
            const mobile = window.innerWidth <= CONFIG.breakpoints.mobile;
            if (this.slidesContainer) this.slidesContainer.style.transform = mobile
                ? `translateY(-${this.currentIndex * 100}%)`
                : `translateX(-${this.currentIndex * 100}%)`;
        }
        if (this.counter) this.counter.textContent = `${this.currentIndex + 1} / ${this.totalSlides}`;
        if (this.navUp) this.navUp.classList.toggle('disabled', this.currentIndex === 0);
        if (this.navDown) this.navDown.classList.toggle('disabled', this.currentIndex === this.totalSlides - 1);
        this.cursorManager.refreshBackdrop();
    }

    preloadAdjacent() {
        const nextImage = this.slides[this.currentIndex + 1]?.querySelector('img');
        if (nextImage?.loading === 'lazy') nextImage.loading = 'eager';
    }

    updateCursorDirection(event) {
        if (event.target?.closest?.('a, button')) return this.cursorManager.setDirectional(null);
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode()) return this.cursorManager.setDirectional(null);
        const rect = this.slider.getBoundingClientRect();
        const leftHalf = event.clientX - rect.left < rect.width / 2;
        if (leftHalf && this.currentIndex > 0) this.cursorManager.setDirectional('left');
        else if (!leftHalf && this.currentIndex < this.totalSlides - 1) this.cursorManager.setDirectional('right');
        else this.cursorManager.setDirectional(null);
    }

    handleMouseMove(event) {
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode()) return;
        if (!this.isDragging) this.updateCursorDirection(event);
        else if (Math.abs(event.pageX - this.startX) > 10) this.isClick = false;
    }
    handleMouseLeave() { this.cursorManager.setDirectional(null); this.isDragging = false; }
    handleMouseDown(event) {
        if (event.target?.closest?.('a, button')) return;
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode()) return;
        this.isDragging = true;
        this.isClick = true;
        this.startX = event.pageX;
    }
    handleMouseUp(event) {
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode() || !this.isDragging) return;
        const delta = event.pageX - this.startX;
        if (delta > 50) this.prev();
        else if (delta < -50) this.next();
        this.isDragging = false;
        if (event.target?.closest?.(CONFIG.selectors.slider)) this.updateCursorDirection(event);
    }
    handleClick(event) {
        if (event.target?.closest?.('a, button')) return;
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode()) return;
        if (!this.isClick) { this.isClick = true; return; }
        const rect = this.slider.getBoundingClientRect();
        if (event.clientX - rect.left > rect.width / 2) this.next();
        else this.prev();
        this.updateCursorDirection(event);
    }
    handleTouchStart(event) {
        if (this.isScrollMode()) return;
        this.touchStartVals = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }
    handleTouchEnd(event) {
        if (this.isScrollMode()) return;
        const dx = event.changedTouches[0].clientX - this.touchStartVals.x;
        const dy = event.changedTouches[0].clientY - this.touchStartVals.y;
        if (window.innerWidth > CONFIG.breakpoints.mobile && Math.abs(dx) > 50) dx > 0 ? this.prev() : this.next();
        if (window.innerWidth <= CONFIG.breakpoints.mobile && Math.abs(dy) > 50) dy > 0 ? this.prev() : this.next();
    }
    handleKey(event) {
        if (this.isScrollMode() || event.defaultPrevented || this.isInteractiveTarget(event.target)) return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); this.next(); }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); this.prev(); }
    }
    handleWheel(event) {
        if (window.innerWidth <= CONFIG.breakpoints.mobile || this.isScrollMode()) return;
        if (event.defaultPrevented || this.isInteractiveTarget(event.target)) return;

        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1;
        const deltaX = event.deltaX * unit;
        const deltaY = event.deltaY * unit;
        if (Math.abs(deltaX) <= Math.abs(deltaY)) return;

        if (event.cancelable) event.preventDefault();
        clearTimeout(this.wheelResetTimeout);
        this.wheelResetTimeout = setTimeout(() => {
            this.wheelAccumulator = 0;
            this.wheelGestureLocked = false;
        }, 50);

        if (this.wheelGestureLocked || Math.abs(deltaX) < 2) return;
        this.wheelAccumulator += deltaX;
        if (Math.abs(this.wheelAccumulator) < 30) return;
        this.wheelGestureLocked = true;
        this.wheelAccumulator > 0 ? this.next() : this.prev();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const layoutManager = new LayoutManager();
    const cursorManager = new CursorManager();
    const sliderManager = new SliderManager(cursorManager);
    window.app = { layoutManager, cursorManager, sliderManager };
});
