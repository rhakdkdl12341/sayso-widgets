/* KairoFlow Lab — shared fee engine.
   Every rate below is a published list price, re-checked 18 Dec 2026.
   Fee base for merchant-of-record platforms = the tax-inclusive total the buyer pays.
   Sources: gumroad.com/pricing · docs.lemonsqueezy.com/help/getting-started/fees ·
            polar.sh/docs/merchant-of-record/fees · notion.com/help/selling-on-marketplace ·
            stripe.com/managed-payments/pricing · stripe.com/pricing
*/
(function (global) {
  "use strict";

  var PLATFORMS = [
    {
      id: "gumroad", name: "Gumroad (direct link)", mor: true,
      calc: function (total) {
        // 10% + $0.50, processing included since the Jan 2025 MoR switch.
        return { platform: total * 0.10 + 0.50, intl: 0, payout: 0, monthly: 0 };
      }
    },
    {
      id: "gumroad-discover", name: "Gumroad (Discover feed)", mor: true,
      calc: function (total) {
        // 30% flat replaces the 10% + $0.50 on Discover-sourced sales.
        return { platform: total * 0.30, intl: 0, payout: 0, monthly: 0 };
      }
    },
    {
      id: "lemon", name: "Lemon Squeezy", mor: true,
      calc: function (total, ctx) {
        var sub = ctx.sub ? total * 0.005 : 0;
        return {
          platform: total * 0.05 + 0.50 + sub,
          intl: ctx.intl ? total * 0.015 : 0,
          payout: 0, monthly: 0
        };
      }
    },
    {
      id: "polar-starter", name: "Polar · Starter (free)", mor: true,
      calc: function (total, ctx) {
        return { platform: total * 0.05 + 0.50, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 0 };
      }
    },
    {
      id: "polar-pro", name: "Polar · Pro ($20/mo)", mor: true,
      calc: function (total, ctx) {
        return { platform: total * 0.038 + 0.40, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 20 };
      }
    },
    {
      id: "polar-growth", name: "Polar · Growth ($100/mo)", mor: true,
      calc: function (total, ctx) {
        return { platform: total * 0.036 + 0.35, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 100 };
      }
    },
    {
      id: "polar-scale", name: "Polar · Scale ($400/mo)", mor: true,
      calc: function (total, ctx) {
        return { platform: total * 0.034 + 0.30, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 400 };
      }
    },
    {
      id: "notion", name: "Notion Marketplace", mor: true,
      calc: function (total, ctx) {
        return {
          platform: total * 0.08 + 0.40,
          intl: 0,
          // 1% FX on the payout itself, for creators paid outside the US.
          fxRate: ctx.nonUS ? 0.01 : 0,
          monthly: 0
        };
      }
    },
    {
      id: "stripe-mp", name: "Stripe Managed Payments", mor: true,
      calc: function (total, ctx) {
        // 3.5% MoR fee on the full amount including tax, on top of standard card pricing.
        var card = total * 0.029 + 0.30;
        var sub = ctx.sub ? total * 0.007 : 0;  // Stripe Billing pay-as-you-go
        return { platform: total * 0.035 + card + sub, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 0 };
      }
    },
    {
      id: "stripe", name: "Stripe direct (you are the seller)", mor: false,
      calc: function (total, ctx) {
        return { platform: total * 0.029 + 0.30, intl: ctx.intl ? total * 0.015 : 0, payout: 0, monthly: 0 };
      }
    }
  ];

  function money(n) {
    var s = (Math.round(n * 100) / 100).toFixed(2);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return "$" + parts.join(".");
  }

  function num(n, d) {
    return Number(n).toLocaleString(undefined, { maximumFractionDigits: d === undefined ? 0 : d });
  }

  /* o = {price, units, vat, intl, sub, nonUS, refund} */
  function compute(o) {
    var price = +o.price || 0;
    var units = +o.units || 0;
    var vat = +o.vat || 0;
    var refunds = (+o.refund || 0) / 100;
    var total = price * (1 + vat);
    var tax = total - price;
    var ctx = { intl: !!o.intl, sub: !!o.sub, nonUS: !!o.nonUS };

    return PLATFORMS.map(function (p) {
      var f = p.calc(total, ctx);
      var intl = f.intl || 0;
      // Net before any payout conversion, then the conversion fee on that amount.
      var netBefore = p.mor
        ? total - tax - f.platform - intl          // MoR keeps and remits the tax
        : price - f.platform - intl;                // you file and remit the tax yourself
      var payout = f.fxRate ? Math.max(netBefore, 0) * f.fxRate : (f.payout || 0);

      var feesOnly = f.platform + intl + payout;
      var netPer = netBefore - payout;

      // Fee shown to the reader = what the platform keeps, never the tax it remits.
      var feePer = feesOnly;
      var effectivePer = netPer - refunds * feesOnly;   // fees are not returned on a refund
      var monthly = effectivePer * units - (f.monthly || 0);

      return {
        id: p.id, name: p.name, mor: p.mor,
        netPer: netPer, effectivePer: effectivePer, feePer: feePer, taxPer: p.mor ? tax : 0,
        monthly: monthly, share: price > 0 ? effectivePer / price : 0,
        parts: f
      };
    }).sort(function (a, b) { return b.monthly - a.monthly; });
  }

  function readForm() {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value : undefined; };
    var c = function (id) { var el = document.getElementById(id); return el ? el.checked : false; };
    return {
      price: +v("price"), units: +v("units"), vat: +v("vat"),
      intl: v("intl") === "1", sub: c("sub"), nonUS: c("nonUS"),
      refund: +v("refund")
    };
  }

  function breakdown(r, o) {
    var total = o.price * (1 + o.vat);
    var out = [];
    out.push("Buyer pays <b>" + money(total) + "</b> (" + money(o.price) + " + " + Math.round(o.vat * 100) + "% tax)");
    if (r.mor) {
      out.push("Tax kept and remitted by the platform: <b>" + money(total - o.price) + "</b>");
      out.push("Platform fee: <b>" + money(r.parts.platform) + "</b>");
      if (r.parts.intl) out.push("International card surcharge: <b>" + money(r.parts.intl) + "</b>");
      var payout = r.feePer - r.parts.platform - (r.parts.intl || 0);
      if (payout > 0.001) out.push("Payout / FX fee: <b>" + money(payout) + "</b>");
    } else {
      out.push("<b>You</b> register for and remit " + money(total - o.price) + " of tax yourself");
      out.push("Processing fee: <b>" + money(r.parts.platform) + "</b>");
      if (r.parts.intl) out.push("International card surcharge: <b>" + money(r.parts.intl) + "</b>");
    }
    if (r.parts.monthly) out.push("Monthly plan fee: <b>" + money(r.parts.monthly) + "</b>");
    out.push("Net per sale: <b>" + money(r.netPer) + "</b> · after " + (+o.refund || 0).toFixed(1) + "% refunds: <b>" + money(r.effectivePer) + "</b>");
    out.push("At " + num(o.units) + " sales/month: <b>" + money(r.monthly) + "</b>");
    return out.join("<br>");
  }

  function render() {
    var o = readForm();
    var res = compute(o);
    var focus = (global.KFL.focusId && res.filter(function (r) { return r.id === global.KFL.focusId; })[0]) || res[0];

    var tbody = document.querySelector("#tbl tbody");
    if (!tbody) return;
    var maxMonthly = Math.max.apply(null, res.map(function (r) { return Math.max(r.monthly, 1); }));
    var hasFocus = !!global.KFL.focusId;

    tbody.innerHTML = res.map(function (r, i) {
      return '<tr class="' + (i === 0 ? "best " : "") + (hasFocus && r.id === focus.id ? "focus" : "") + '" data-id="' + r.id + '">' +
        '<td><b>' + r.name + '</b> ' +
          '<span class="pill ' + (r.mor ? "mor\">MoR" : "own\">you file tax") + '</span>' +
          (hasFocus && r.id === focus.id ? ' <span class="pill this">this page</span>' : '') + '</td>' +
        '<td class="num">' + money(r.feePer) + '</td>' +
        '<td class="num">' + money(r.effectivePer) + '</td>' +
        '<td class="num"><b>' + money(r.monthly) + '</b></td>' +
        '<td><div class="bar"><i style="width:' + Math.max(4, Math.round(r.share * 100)) + '%"></i></div>' +
          '<small style="color:#6b7280">' + (r.share * 100).toFixed(1) + '% of price</small></td>' +
        '</tr>';
    }).join("");

    Array.prototype.forEach.call(tbody.querySelectorAll("tr"), function (tr) {
      tr.style.cursor = "pointer";
      tr.addEventListener("click", function () {
        var r = res.filter(function (x) { return x.id === tr.getAttribute("data-id"); })[0];
        document.getElementById("bd").innerHTML = breakdown(r, o);
      });
    });

    var gross = document.getElementById("k-gross");
    if (gross) gross.textContent = money(o.price * (1 + o.vat) * o.units);
    var net = document.getElementById("k-net");
    if (net) net.textContent = money(focus.monthly);
    var keep = document.getElementById("k-keep");
    if (keep) keep.textContent = (focus.share * 100).toFixed(1) + "%";

    var rv = document.getElementById("refundv");
    if (rv) rv.textContent = (+o.refund || 0).toFixed(1);

    var bd = document.getElementById("bd");
    if (bd) bd.innerHTML = breakdown(focus, o);

    var note = document.getElementById("noteBest");
    if (note && res.length) {
      note.textContent = "Highest monthly net here: " + res[0].name + " at " + money(res[0].monthly) +
        ". Gap to the lowest option: " + money(res[0].monthly - res[res.length - 1].monthly) + " per month.";
    }
  }

  /* Price ladder built by the same engine, so the prose table and the
     calculator can never disagree. Prices are pre-tax amounts. */
  function ladder(tableId, platformId, prices) {
    var table = document.getElementById(tableId);
    if (!table) return;
    prices = prices || [5, 9, 15, 29, 49, 99];

    function pick(o) {
      return compute(o).filter(function (r) { return r.id === platformId; })[0];
    }

    var head = '<thead><tr><th>Price</th>' +
      '<th class="num">Fee · US card</th><th class="num">You keep</th><th class="num">Rate</th>' +
      '<th class="num">Fee · 20% VAT, non-US card</th><th class="num">You keep</th><th class="num">Rate</th>' +
      '</tr></thead>';

    var rows = prices.map(function (p) {
      var us = pick({ price: p, units: 1, vat: 0, intl: false, refund: 0, sub: false, nonUS: true });
      var eu = pick({ price: p, units: 1, vat: 0.20, intl: true, refund: 0, sub: false, nonUS: true });
      return '<tr><td><b>$' + p + '</b></td>' +
        '<td class="num">' + money(us.feePer) + '</td>' +
        '<td class="num">' + money(us.netPer) + '</td>' +
        '<td class="num">' + (us.feePer / p * 100).toFixed(1) + '%</td>' +
        '<td class="num">' + money(eu.feePer) + '</td>' +
        '<td class="num">' + money(eu.netPer) + '</td>' +
        '<td class="num">' + (eu.feePer / p * 100).toFixed(1) + '%</td>' +
        '</tr>';
    });

    table.innerHTML = head + '<tbody>' + rows.join("") + '</tbody>';
  }

  function mount(cfg) {
    cfg = cfg || {};
    global.KFL.focusId = cfg.focus || null;

    var set = function (id, val) { var el = document.getElementById(id); if (el !== null && val !== undefined) el.value = val; };
    set("price", cfg.price);
    set("units", cfg.units);
    // the VAT options carry two-decimal values, so a preset of 0.2 must match "0.20"
    if (cfg.vat !== undefined) set("vat", Number(cfg.vat).toFixed(2));
    set("intl", cfg.intl === false ? "0" : (cfg.intl === undefined ? undefined : "1"));
    set("refund", cfg.refund);
    var sub = document.getElementById("sub");
    if (sub && cfg.sub !== undefined) sub.checked = !!cfg.sub;
    var nonUS = document.getElementById("nonUS");
    if (nonUS && cfg.nonUS !== undefined) nonUS.checked = !!cfg.nonUS;

    ["price", "units", "vat", "intl", "refund", "sub", "nonUS"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });
    render();
  }

  global.KFL = {
    PLATFORMS: PLATFORMS, compute: compute, money: money, num: num,
    mount: mount, render: render, breakdown: breakdown, ladder: ladder, focusId: null
  };
})(window);
