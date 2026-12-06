// SoulSync — ssync.net interactions.
// Orbit + pipeline animations are drawn fresh here: nodes sit on a ring
// around the logo with live spokes, and pipeline flows run along curves
// into (and out of) the center mark. Everything pauses off-screen and
// respects prefers-reduced-motion.

(function () {
    'use strict';
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Nav ---------- */
    var nav = document.querySelector('.navbar');
    if (nav) {
        var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 24); };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    /* ---------- Reveal on scroll ---------- */
    var revealEls = document.querySelectorAll('.reveal');
    if (reduced || !('IntersectionObserver' in window)) {
        revealEls.forEach(function (el) { el.classList.add('visible'); });
    } else {
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        revealEls.forEach(function (el) { io.observe(el); });
    }

    /* ---------- Copy buttons ---------- */
    document.querySelectorAll('[data-copy]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var text = btn.getAttribute('data-copy');
            var done = function () {
                btn.classList.add('copied');
                setTimeout(function () { btn.classList.remove('copied'); }, 1600);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done, done);
            } else { done(); }
        });
    });

    /* ---------- GitHub star count ---------- */
    var starEl = document.getElementById('star-count');
    if (starEl) {
        fetch('https://api.github.com/repos/Nezreka/SoulSync')
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (typeof d.stargazers_count === 'number') {
                    starEl.textContent = d.stargazers_count.toLocaleString('en-US');
                    var chip = document.getElementById('stars-chip');
                    if (chip) chip.hidden = false;
                }
            })
            .catch(function () { /* the chip just stays hidden */ });
    }

    /* ---------- Visibility helper: run raf loops only on screen ---------- */
    function watchVisibility(el, fn) {
        var visible = false;
        if (!('IntersectionObserver' in window)) { fn(true); return function () { return true; }; }
        var obs = new IntersectionObserver(function (entries) {
            visible = entries[0].isIntersecting;
            fn(visible);
        }, { threshold: 0.05 });
        obs.observe(el);
        return function () { return visible; };
    }

    /* ---------- Hero particles ---------- */
    var heroCanvas = document.getElementById('hero-particles');
    if (heroCanvas && !reduced) {
        var hctx = heroCanvas.getContext('2d');
        var hw = 0, hh = 0, dots = [], heroRunning = false, heroRaf = null;
        var TINTS = ['58,123,213', '123,92,201', '198,93,123', '31,168,184'];

        function heroResize() {
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            hw = heroCanvas.parentElement.offsetWidth;
            hh = heroCanvas.parentElement.offsetHeight;
            heroCanvas.width = hw * dpr;
            heroCanvas.height = hh * dpr;
            heroCanvas.style.width = hw + 'px';
            heroCanvas.style.height = hh + 'px';
            hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            dots = [];
            var count = Math.min(90, Math.floor(hw / 14));
            for (var i = 0; i < count; i++) {
                dots.push({
                    x: Math.random() * hw, y: Math.random() * hh,
                    vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
                    r: Math.random() * 1.4 + 0.4, a: Math.random() * 0.35 + 0.08,
                    c: TINTS[i % TINTS.length]
                });
            }
        }

        function heroDraw() {
            if (!heroRunning) { heroRaf = null; return; }
            hctx.clearRect(0, 0, hw, hh);
            var i, j, p, q, dx, dy, dist;
            for (i = 0; i < dots.length; i++) {
                p = dots[i];
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = hw; if (p.x > hw) p.x = 0;
                if (p.y < 0) p.y = hh; if (p.y > hh) p.y = 0;
                hctx.beginPath();
                hctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                hctx.fillStyle = 'rgba(' + p.c + ',' + p.a + ')';
                hctx.fill();
            }
            if (hw > 640) {
                var max = Math.min(dots.length, 42);
                for (i = 0; i < max; i++) {
                    for (j = i + 1; j < max; j++) {
                        dx = dots[i].x - dots[j].x; dy = dots[i].y - dots[j].y;
                        dist = Math.sqrt(dx * dx + dy * dy);
                        if (dist < 120) {
                            hctx.beginPath();
                            hctx.moveTo(dots[i].x, dots[i].y);
                            hctx.lineTo(dots[j].x, dots[j].y);
                            hctx.strokeStyle = 'rgba(160,170,220,' + (0.05 * (1 - dist / 120)) + ')';
                            hctx.lineWidth = 0.5;
                            hctx.stroke();
                        }
                    }
                }
            }
            heroRaf = requestAnimationFrame(heroDraw);
        }

        heroResize();
        window.addEventListener('resize', heroResize);
        watchVisibility(heroCanvas, function (v) {
            heroRunning = v;
            if (v && !heroRaf) heroRaf = requestAnimationFrame(heroDraw);
        });
    }

    /* ---------- Orbit (metadata sources) ---------- */
    document.querySelectorAll('.orbital-wrap').forEach(function (wrap) {
        var canvas = wrap.querySelector('.orbital-canvas');
        var orbit = wrap.querySelector('.orbital');
        if (!canvas || !orbit) return;
        var nodes = Array.prototype.slice.call(orbit.querySelectorAll('.service-node'));
        var ctx = canvas.getContext('2d');
        var W = 0, rotation = 0, running = false, raf = null, last = 0;

        function size() {
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = wrap.clientWidth;
            canvas.width = W * dpr;
            canvas.height = W * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function place(rot) {
            var cx = W / 2, cy = W / 2, r = W / 2 - 25;
            var pts = [];
            nodes.forEach(function (node) {
                var a = (parseFloat(node.getAttribute('data-angle') || '0') * Math.PI / 180) + rot;
                var x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
                node.style.transform = 'translate(-50%,-50%) translate(' + (x - cx) + 'px,' + (y - cy) + 'px)';
                pts.push({ x: x, y: y, color: node.getAttribute('data-color') || '#7b5cc9' });
            });
            return { cx: cx, cy: cy, pts: pts };
        }

        function draw(now) {
            if (!running) { raf = null; return; }
            var dt = Math.min(now - last, 50); last = now;
            rotation += dt * (Math.PI * 2 / 90000); // one turn per 90s
            var g = place(rotation);
            ctx.clearRect(0, 0, W, W);
            g.pts.forEach(function (p) {
                ctx.beginPath();
                ctx.moveTo(g.cx, g.cy);
                ctx.lineTo(p.x, p.y);
                ctx.strokeStyle = 'rgba(150,160,210,0.10)';
                ctx.lineWidth = 1;
                ctx.stroke();
            });
            // one pulse at a time travels out to a node, round-robin
            var cycle = (now % (nodes.length * 1400));
            var idx = Math.floor(cycle / 1400);
            var t = (cycle % 1400) / 1400;
            var target = g.pts[idx % g.pts.length];
            if (target) {
                var px = g.cx + (target.x - g.cx) * t;
                var py = g.cy + (target.y - g.cy) * t;
                ctx.beginPath();
                ctx.arc(px, py, 2.4, 0, Math.PI * 2);
                ctx.fillStyle = target.color;
                ctx.shadowColor = target.color;
                ctx.shadowBlur = 8;
                ctx.fill();
                ctx.shadowBlur = 0;
            }
            raf = requestAnimationFrame(draw);
        }

        size();
        window.addEventListener('resize', function () { size(); if (reduced) place(0); });
        if (reduced) { place(0); return; }
        watchVisibility(wrap, function (v) {
            running = v;
            if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); }
        });
    });

    /* ---------- Pipelines (sources -> SoulSync -> servers) ---------- */
    document.querySelectorAll('.pipeline-wrap').forEach(function (wrap) {
        var canvas = wrap.querySelector('.pipeline-canvas');
        var center = wrap.querySelector('.pipeline-center img');
        if (!canvas || !center) return;
        var ctx = canvas.getContext('2d');
        var nodes = Array.prototype.slice.call(wrap.querySelectorAll('.pipeline-node'));
        var W = 0, H = 0, running = false, raf = null;
        var flows = [];

        function build() {
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = wrap.clientWidth; H = wrap.clientHeight;
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            var wr = wrap.getBoundingClientRect();
            var cr = center.getBoundingClientRect();
            var cx = cr.left - wr.left + cr.width / 2;
            var cy = cr.top - wr.top + cr.height / 2;
            flows = nodes.map(function (node) {
                var nr = node.getBoundingClientRect();
                var nx = nr.left - wr.left + nr.width / 2;
                var ny = nr.top - wr.top + nr.height / 2;
                var side = node.getAttribute('data-side');
                var from, to;
                if (side === 'left') { from = { x: nx, y: ny }; to = { x: cx, y: cy }; }
                else { from = { x: cx, y: cy }; to = { x: nx, y: ny }; }
                var mx = (from.x + to.x) / 2;
                return {
                    from: from, to: to,
                    ctrl: { x: mx, y: from.y === to.y ? from.y : (from.y + to.y) / 2 },
                    color: node.getAttribute('data-color') || '#7b5cc9',
                    phase: Math.random()
                };
            });
        }

        function quad(f, t) {
            var u = 1 - t;
            return {
                x: u * u * f.from.x + 2 * u * t * f.ctrl.x + t * t * f.to.x,
                y: u * u * f.from.y + 2 * u * t * f.ctrl.y + t * t * f.to.y
            };
        }

        function draw(now) {
            if (!running) { raf = null; return; }
            ctx.clearRect(0, 0, W, H);
            flows.forEach(function (f) {
                ctx.beginPath();
                ctx.moveTo(f.from.x, f.from.y);
                ctx.quadraticCurveTo(f.ctrl.x, f.ctrl.y, f.to.x, f.to.y);
                ctx.strokeStyle = 'rgba(150,160,210,0.10)';
                ctx.lineWidth = 1;
                ctx.stroke();
                for (var k = 0; k < 2; k++) {
                    var t = ((now / 2600) + f.phase + k * 0.5) % 1;
                    var p = quad(f, t);
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
                    ctx.fillStyle = f.color;
                    ctx.shadowColor = f.color;
                    ctx.shadowBlur = 7;
                    ctx.fill();
                    ctx.shadowBlur = 0;
                }
            });
            raf = requestAnimationFrame(draw);
        }

        function start() {
            build();
            if (reduced) {
                ctx.clearRect(0, 0, W, H);
                flows.forEach(function (f) {
                    ctx.beginPath();
                    ctx.moveTo(f.from.x, f.from.y);
                    ctx.quadraticCurveTo(f.ctrl.x, f.ctrl.y, f.to.x, f.to.y);
                    ctx.strokeStyle = 'rgba(150,160,210,0.14)';
                    ctx.stroke();
                });
                return;
            }
            watchVisibility(wrap, function (v) {
                running = v;
                if (v && !raf) raf = requestAnimationFrame(draw);
            });
        }

        if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { setTimeout(start, 30); }); }
        else { window.addEventListener('load', start); }
        var rsz;
        window.addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(build, 200); });
    });
})();
