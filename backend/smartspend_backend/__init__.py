import pymysql

# Allow PyMySQL to act as a drop-in replacement for mysqlclient in Django 5.x+
pymysql.version_info = (2, 2, 1, "final", 0)
pymysql.install_as_MySQLdb()

