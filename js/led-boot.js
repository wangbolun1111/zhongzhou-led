(function () {
      var params = new URLSearchParams(location.search);
      var wrap = document.getElementById('stage-wrap');

      // 把 stage / debug 透传给 iframe；raw 只影响外层是否缩放
      var inner = new URLSearchParams({ stage: 'led' });
      if (params.get('debug')) inner.set('debug', params.get('debug'));
      document.getElementById('app').src = './index.html?' + inner.toString();

      // ?raw=1：不缩放，供截图/调试用 1:1 渲染
      if (params.get('raw') === '1') {
        document.documentElement.setAttribute('data-raw', '1');
        wrap.style.setProperty('--stage-scale', '1');
        return;
      }

      function fit() {
        var scale = Math.min(window.innerWidth / 2752, window.innerHeight / 688);
        wrap.style.setProperty('--stage-scale', String(scale));
      }

      window.addEventListener('resize', fit);
      fit();
    })();
