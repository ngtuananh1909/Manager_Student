process.env.SCHOOLJUDGE_DB_MODE = 'json';
process.env.SCHOOLJUDGE_DATA_DIR = 'C:/Users/qkhai/AppData/Roaming/chaucaojudge/data';

console.log('Mode set to JSON. Data dir:', process.env.SCHOOLJUDGE_DATA_DIR);

require('./import_tailieu_contests_and_roadmap.cjs');
