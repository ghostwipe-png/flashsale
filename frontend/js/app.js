// app.js - Main application initialization

function showToast(msg) {
  var t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function() { t.classList.remove('show'); }, 2500);
}

function init() {
  // Setup admin gear icon
  var adminLink = document.getElementById('adminLink');
  if (adminLink) {
    adminLink.onclick = handleAdminClick;
  }
  
  // Setup nav link clicks for smooth scrolling
  var navLinks = document.querySelectorAll('.nav-links a[data-cat]');
  navLinks.forEach(function(link) {
    link.onclick = function(e) {
      e.preventDefault();
      var slug = this.getAttribute('data-cat');
      scrollToSection(slug);
    };
  });
  
  // Setup admin form
  setupAdminForm();
  
  // Load products
  loadProducts();
}

// Run when DOM is ready
document.addEventListener('DOMContentLoaded', init);
