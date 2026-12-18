CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, categoryId INTEGER NOT NULL, price REAL NOT NULL, stock INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cart (visitor TEXT NOT NULL, productId INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL, PRIMARY KEY(visitor, productId));
INSERT OR IGNORE INTO products (id, name, categoryId, price, stock) VALUES (1001,'MacBook Air',2,5999,12),(1002,'小米 15',1,3999,20),(1003,'iPad Air',3,4299,8);
