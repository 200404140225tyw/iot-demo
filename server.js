require('dotenv').config();
const mqtt = require('mqtt');
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const DATA_FILE = path.join(__dirname, 'iot-data.json');

// 提供静态文件服务
app.use(express.static(path.join(__dirname, 'public')));

// 初始化数据文件
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify([]));
}

// 读取数据
function readData() {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

// 保存数据
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// 添加数据
function addTelemetry(deviceId, ts, temperature, humidity) {
  const data = readData();
  const newRecord = {
    id: data.length > 0 ? Math.max(...data.map(d => d.id)) + 1 : 1,
    deviceId,
    ts,
    temperature,
    humidity
  };
  data.push(newRecord);
  // 只保留最近 1000 条记录，避免文件过大
  if (data.length > 1000) {
    data.shift();
  }
  saveData(data);
}

const url = process.env.MQTT_URL || 'mqtt://localhost:1883';
const topic = process.env.TOPIC || 'iot/demo/temperature';

const client = mqtt.connect(url, {
  username: process.env.MQTT_USERNAME || undefined,
  password: process.env.MQTT_PASSWORD || undefined,
});

client.on('connect', () => {
  console.log('[SRV] MQTT connected');
  client.subscribe(topic);
});

client.on('message', (t, payload) => {
  try {
    const d = JSON.parse(payload.toString());
    addTelemetry(d.deviceId, d.ts, d.temperature, d.humidity);
    process.stdout.write('.');
  } catch (e) {
    console.error('\n[SRV] Invalid payload:', e.message);
  }
});

// 提供简单查询接口
app.get('/api/data/latest', (req, res) => {
  const data = readData();
  const limit = parseInt(req.query.limit) || 20;
  const latest = data
    .sort((a, b) => b.ts - a.ts)
    .slice(0, limit);
  res.json(latest);
});

app.listen(3000, () => {
  console.log('HTTP API: http://localhost:3000/api/data/latest');
  console.log('可视化页面: http://localhost:3000');
});

