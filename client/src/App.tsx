import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { CartDrawer } from './components/CartDrawer';
import { TelegramShell } from './components/telegram/TelegramShell';
import { Home } from './pages/Home';

import { Catalog } from './pages/Catalog';
import { ProductDetail } from './pages/ProductDetail';
import { Checkout } from './pages/Checkout';
import { Cart } from './pages/Cart';
import { OrderConfirmation } from './pages/OrderConfirmation';
import { Admin } from './pages/Admin';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Account } from './pages/Account';
import { About } from './pages/About';
import { Contact } from './pages/Contact';
import { HowToOrder } from './pages/HowToOrder';
import { ScrollToTop } from './components/common/ScrollToTop';
import { isTelegramMiniApp } from './lib/telegram';

export const App: React.FC = () => {
  const [miniApp] = useState(() => isTelegramMiniApp());

  const routes = (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/catalog" element={<Catalog />} />
      <Route path="/product/:id" element={<ProductDetail />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/order-confirmation/:tranId" element={<OrderConfirmation />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/account" element={<Account />} />
      <Route path="/about" element={<About />} />
      <Route path="/how-to-order" element={<HowToOrder />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/admin/*" element={<Admin />} />
    </Routes>
  );

  return (
    <BrowserRouter>
      <ScrollToTop />
      {miniApp ? (
        <TelegramShell>{routes}</TelegramShell>
      ) : (
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <CartDrawer />
          <main className="flex-1">{routes}</main>
        </div>
      )}
    </BrowserRouter>
  );
};

export default App;
