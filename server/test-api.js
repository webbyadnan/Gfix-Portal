const jwt = require('jsonwebtoken');
const http = require('http');

const JWT_SECRET = process.env.JWT_SECRET || 'gfix-super-secret-key-123';

const token = jwt.sign(
  { userId: 'cmqwvtkoj000boh4ltqlnpqh5', role: 'LEADER' }, // Using a fake leader ID
  JWT_SECRET,
  { expiresIn: '7d' }
);

console.log('Generated token:', token);

const endpoints = [
  '/api/leader/tasks/clxy9h77z000008j75c1w000z',
  '/api/leader/team/members',
  '/api/tasks/clxy9h77z000008j75c1w000z/comments',
  '/api/tasks/clxy9h77z000008j75c1w000z/attachments',
  '/api/ai/tasks/clxy9h77z000008j75c1w000z/summary'
];

endpoints.forEach(path => {
  const req = http.request({
    hostname: 'localhost',
    port: 4000,
    path: path,
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  }, res => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log(`[${res.statusCode}] GET ${path}`);
      if (res.statusCode === 401) {
        console.log(`!!! 401 ON ${path} !!!`);
        console.log(data);
      }
    });
  });
  
  req.on('error', err => {
    console.error(`Error on ${path}:`, err.message);
  });
  
  req.end();
});
