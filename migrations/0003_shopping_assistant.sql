CREATE TABLE IF NOT EXISTS product_details (
  productId INTEGER PRIMARY KEY REFERENCES products(id),
  brand TEXT NOT NULL,
  specs TEXT NOT NULL
);

-- statement
INSERT OR IGNORE INTO products (id, name, categoryId, price, stock) VALUES
  (2001, 'ThinkBook 14 开发版', 2, 4999, 15),
  (2002, '灵耀 14 轻薄版', 2, 5499, 8),
  (2003, '小新 Pro 16', 2, 6299, 5),
  (2004, 'Redmi Note 14', 1, 1599, 18),
  (2005, '一加 Ace 5', 1, 2599, 6),
  (2006, '小米平板 7', 3, 2199, 11),
  (2007, '漫步者 W820NB', 4, 329, 20),
  (2008, '小米手环 9 Pro', 5, 399, 10),
  (2009, '戴尔 24 英寸办公显示器', 6, 899, 14),
  (2010, '联想 27 英寸 2K 显示器', 6, 1399, 9),
  (2011, '罗技 M650 无线鼠标', 7, 199, 25),
  (2012, '小米便携鼠标 2', 7, 89, 30),
  (2013, 'ThinkBook 16 独显版', 2, 7199, 0);

-- statement
INSERT OR IGNORE INTO product_details (productId, brand, specs) VALUES
  (1001, 'Apple', '{"内存":"16 GB","硬盘":"256 GB SSD","屏幕":"13.6 英寸","重量":"1.24 kg","用途":"前端开发、移动办公"}'),
  (1002, '小米', '{"内存":"12 GB","存储":"256 GB","屏幕":"6.36 英寸"}'),
  (1003, 'Apple', '{"存储":"128 GB","屏幕":"11 英寸","用途":"阅读、手写笔记"}'),
  (2001, '联想', '{"内存":"32 GB","硬盘":"1 TB SSD","屏幕":"14 英寸","重量":"1.40 kg","用途":"前端开发、办公"}'),
  (2002, '华硕', '{"内存":"32 GB","硬盘":"1 TB SSD","屏幕":"14 英寸","重量":"1.20 kg","用途":"前端开发、移动办公"}'),
  (2003, '联想', '{"内存":"32 GB","硬盘":"1 TB SSD","屏幕":"16 英寸","重量":"1.92 kg","用途":"前端开发、轻度游戏"}'),
  (2004, 'Redmi', '{"内存":"8 GB","存储":"256 GB","屏幕":"6.67 英寸"}'),
  (2005, '一加', '{"内存":"12 GB","存储":"256 GB","屏幕":"6.78 英寸"}'),
  (2006, '小米', '{"内存":"8 GB","存储":"128 GB","屏幕":"11.2 英寸"}'),
  (2007, '漫步者', '{"类型":"头戴式","降噪":"主动降噪"}'),
  (2008, '小米', '{"屏幕":"AMOLED","用途":"运动记录"}'),
  (2009, '戴尔', '{"分辨率":"1920 × 1080","接口":"HDMI","刷新率":"75 Hz"}'),
  (2010, '联想', '{"分辨率":"2560 × 1440","接口":"HDMI、DisplayPort","刷新率":"100 Hz"}'),
  (2011, '罗技', '{"连接":"蓝牙、USB 接收器","特点":"静音按键"}'),
  (2012, '小米', '{"连接":"蓝牙、USB 接收器","特点":"便携"}'),
  (2013, '联想', '{"内存":"32 GB","硬盘":"1 TB SSD","屏幕":"16 英寸","用途":"游戏、图形处理"}');

-- statement
CREATE TABLE IF NOT EXISTS shopping_preferences (
  visitor TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

-- statement
CREATE TABLE IF NOT EXISTS knowledge_embeddings (
  version TEXT PRIMARY KEY,
  vectors TEXT NOT NULL
);

-- statement
CREATE TABLE IF NOT EXISTS assistant_usage (
  day TEXT NOT NULL,
  visitor TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor)
);

-- statement
CREATE TABLE IF NOT EXISTS cart_additions (
  visitor TEXT NOT NULL,
  id TEXT NOT NULL,
  items TEXT NOT NULL,
  PRIMARY KEY (visitor, id)
);

-- statement
CREATE TRIGGER IF NOT EXISTS apply_cart_addition
AFTER INSERT ON cart_additions
BEGIN
  INSERT INTO cart (visitor, productId, quantity)
  SELECT NEW.visitor, json_extract(value, '$.productId'), json_extract(value, '$.quantity')
  FROM json_each(NEW.items) WHERE 1
  ON CONFLICT (visitor, productId) DO UPDATE SET quantity = cart.quantity + excluded.quantity;
END;

-- statement
CREATE TABLE IF NOT EXISTS demo_orders (
  visitor TEXT NOT NULL,
  id TEXT NOT NULL,
  items TEXT NOT NULL,
  total INTEGER NOT NULL,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (visitor, id)
);

-- statement
CREATE TRIGGER IF NOT EXISTS complete_demo_order
AFTER INSERT ON demo_orders
BEGIN
  DELETE FROM cart WHERE visitor = NEW.visitor;
END;
