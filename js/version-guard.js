// 版本守卫：GitHub Pages 对 HTML 有 10 分钟缓存（max-age=600），
    // 旧页面也能靠这段自动换到新版本，免去用户手动强刷。
    (function () {
      var current = document.documentElement.dataset.version;
      fetch('./package.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (pkg) {
          if (!pkg || !pkg.version || pkg.version === current) return;
          var url = new URL(location.href);
          // 已经带着目标版本号还进不来，就说明是缓存或部署没完成，别再刷了（防死循环）
          if (url.searchParams.get('v') === pkg.version) return;
          url.searchParams.set('v', pkg.version);
          location.replace(url.toString());
        })
        .catch(function () {});
    })();
