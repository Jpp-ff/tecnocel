-- 003_seed_ordenes.sql — Responsabilidad ÚNICA: órdenes de prueba para LOCAL.
-- Fechas relativas al momento de crear la base (últimas 8 semanas).
-- Teléfonos ficticios 5210000000XXX: el bot los excluye de los avisos.
-- Toda orden "listo" o "entregado" nace con notificado = TRUE.

INSERT INTO ordenes_servicio
  (id_orden, nombre_cliente, telefono, dispositivo, modelo_especifico, problema, estado,
   fecha_cotizacion, fecha_listo, fecha_entrega, notas_entrega, notificado)
VALUES
  ('ORD-1700000100001', 'Ana Prueba', '5210000000001@s.whatsapp.net', 'Smartphone', 'iPhone 13', 'Pantalla estrellada', 'entregado', now() - 54 * INTERVAL '1 day', now() - 51 * INTERVAL '1 day', now() - 49 * INTERVAL '1 day', 'Entregado con mica nueva', TRUE),
  ('ORD-1700000100002', 'Bruno Prueba', '5210000000002@s.whatsapp.net', 'Laptop/PC', 'HP Pavilion 15', 'No enciende', 'entregado', now() - 50 * INTERVAL '1 day', now() - 44 * INTERVAL '1 day', now() - 42 * INTERVAL '1 day', '', TRUE),
  ('ORD-1700000100003', 'Carla Prueba', '5210000000003@s.whatsapp.net', 'Consola', 'PS5 Slim', 'Se apaga por sobrecalentamiento', 'entregado', now() - 47 * INTERVAL '1 day', now() - 43 * INTERVAL '1 day', now() - 41 * INTERVAL '1 day', 'Limpieza y pasta térmica', TRUE),
  ('ORD-1700000100004', 'Diego Prueba', '5210000000004@s.whatsapp.net', 'Tablet', 'iPad 9', 'Cristal táctil roto', 'entregado', now() - 43 * INTERVAL '1 day', now() - 38 * INTERVAL '1 day', now() - 37 * INTERVAL '1 day', '', TRUE),
  ('ORD-1700000100005', 'Elena Prueba', '5210000000005@s.whatsapp.net', 'Smartphone', 'Galaxy A54', 'La batería dura muy poco', 'entregado', now() - 38 * INTERVAL '1 day', now() - 36 * INTERVAL '1 day', now() - 35 * INTERVAL '1 day', 'Batería nueva', TRUE),
  ('ORD-1700000100006', 'Ana Prueba', '5210000000001@s.whatsapp.net', 'Tablet', 'Galaxy Tab A8', 'Puerto de carga flojo', 'entregado', now() - 33 * INTERVAL '1 day', now() - 29 * INTERVAL '1 day', now() - 27 * INTERVAL '1 day', '', TRUE),
  ('ORD-1700000100007', 'Fabián Prueba', '5210000000006@s.whatsapp.net', 'Smartphone', 'Moto G54', 'El micrófono falla en llamadas', 'entregado', now() - 24 * INTERVAL '1 day', now() - 21 * INTERVAL '1 day', now() - 19 * INTERVAL '1 day', '', TRUE),
  ('ORD-1700000100008', 'Gloria Prueba', '5210000000007@s.whatsapp.net', 'Consola', 'Nintendo Switch', 'El control izquierdo se mueve solo', 'entregado', now() - 17 * INTERVAL '1 day', now() - 13 * INTERVAL '1 day', now() - 10 * INTERVAL '1 day', 'Joystick reemplazado', TRUE),
  ('ORD-1700000100009', 'Hugo Prueba', '5210000000008@s.whatsapp.net', 'Laptop/PC', 'Lenovo IdeaPad 3', 'Teclado con teclas muertas', 'listo', now() - 36 * INTERVAL '1 day', now() - 28 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100010', 'Irene Prueba', '5210000000009@s.whatsapp.net', 'Smartphone', 'Redmi Note 12', 'Pantalla en negro', 'listo', now() - 26 * INTERVAL '1 day', now() - 22 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100011', 'Jorge Prueba', '5210000000010@s.whatsapp.net', 'Consola', 'Xbox Series S', 'No lee la red WiFi', 'listo', now() - 20 * INTERVAL '1 day', now() - 15 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100012', 'Karina Prueba', '5210000000011@s.whatsapp.net', 'Tablet', 'Lenovo Tab M10', 'Se reinicia sola', 'listo', now() - 15 * INTERVAL '1 day', now() - 11 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100013', 'Ana Prueba', '5210000000001@s.whatsapp.net', 'Smartphone', 'iPhone XR', 'Cámara trasera borrosa', 'listo', now() - 12 * INTERVAL '1 day', now() - 8 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100014', 'Luis Prueba', '5210000000012@s.whatsapp.net', 'Laptop/PC', 'Dell Inspiron 14', 'Bisagra quebrada', 'listo', now() - 9 * INTERVAL '1 day', now() - 4 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100015', 'Marta Prueba', '5210000000013@s.whatsapp.net', 'Smartphone', 'Honor X6', 'El botón de encendido está hundido', 'listo', now() - 6 * INTERVAL '1 day', now() - 2 * INTERVAL '1 day', NULL, '', TRUE),
  ('ORD-1700000100016', 'Nadia Prueba', '5210000000014@s.whatsapp.net', 'Smartphone', 'Galaxy S21', 'Tapa trasera rota', 'en_reparacion', now() - 21 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100017', 'Óscar Prueba', '5210000000015@s.whatsapp.net', 'Laptop/PC', 'MacBook Air 2019', 'Derrame de líquido', 'en_reparacion', now() - 16 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100018', 'Paola Prueba', '5210000000016@s.whatsapp.net', 'Consola', 'PS4', 'No expulsa los discos', 'en_reparacion', now() - 13 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100019', 'Quetzal Prueba', '5210000000017@s.whatsapp.net', 'Tablet', 'iPad Air 4', 'Pantalla con líneas', 'en_reparacion', now() - 10 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100020', 'Raúl Prueba', '5210000000018@s.whatsapp.net', 'Smartphone', 'iPhone 11', 'El altavoz suena distorsionado', 'en_reparacion', now() - 7 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100021', 'Sofía Prueba', '5210000000019@s.whatsapp.net', 'Laptop/PC', 'Acer Aspire 5', 'Muy lenta y hace ruido', 'en_reparacion', now() - 5 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100022', 'Tomás Prueba', '5210000000020@s.whatsapp.net', 'Consola', 'Nintendo Switch OLED', 'No carga en la base', 'en_reparacion', now() - 3 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100023', 'Úrsula Prueba', '5210000000021@s.whatsapp.net', 'Smartphone', 'Moto E22', 'Cristal quebrado', 'pendiente', now() - 11 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100024', 'Víctor Prueba', '5210000000022@s.whatsapp.net', 'Tablet', 'Galaxy Tab S6 Lite', 'La pluma no responde', 'pendiente', now() - 8 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100025', 'Wendy Prueba', '5210000000023@s.whatsapp.net', 'Laptop/PC', 'Asus VivoBook', 'Pantalla parpadea', 'pendiente', now() - 6 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100026', 'Ana Prueba', '5210000000001@s.whatsapp.net', 'Consola', 'Xbox One', 'Ventilador hace mucho ruido', 'pendiente', now() - 4 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100027', 'Ximena Prueba', '5210000000024@s.whatsapp.net', 'Smartphone', 'Poco X5', 'Cayó al agua', 'pendiente', now() - 3 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100028', 'Yahir Prueba', '5210000000025@s.whatsapp.net', 'Smartphone', 'Oppo A17', 'Los audífonos no se detectan', 'pendiente', now() - 2 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100029', 'Zoe Prueba', '5210000000026@s.whatsapp.net', 'Tablet', 'Fire HD 10', 'La batería está inflada', 'pendiente', now() - 1 * INTERVAL '1 day', NULL, NULL, '', FALSE),
  ('ORD-1700000100030', 'Beto Prueba', '5210000000027@s.whatsapp.net', 'Laptop/PC', 'HP 240 G8', 'Disco duro dañado', 'pendiente', now() - 0.1 * INTERVAL '1 day', NULL, NULL, '', FALSE);
