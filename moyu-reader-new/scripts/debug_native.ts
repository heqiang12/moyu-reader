import * as http from 'http';
import * as iconv from 'iconv-lite';

const hostname = 'www.80zw.la';
const path = '/modules/article/search.php';
const keyword = '我的'; // GBK: %CE%D2%B5%C4
const body = 'searchkey=%CE%D2%B5%C4&searchtype=articlename';

const options = {
    hostname: hostname,
    port: 80,
    path: path,
    method: 'POST',
    headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Origin': 'http://www.80zw.la',
        'Referer': 'http://www.80zw.la/',
        'Connection': 'close' // avoid hang
    }
};

console.log('Sending Request...');
const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
    
    // Check for 302
    if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400) {
        console.log('Redirect to:', res.headers.location);
    }

    const chunks: Buffer[] = [];
    res.on('data', (chunk) => {
        chunks.push(chunk);
    });
    
    res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        console.log(`Body Length: ${buffer.length}`);
        // Decode GBK
        const html = iconv.decode(buffer, 'gbk');
        console.log('Body snippet:', html.substring(0, 500));
        
        if (html.includes('storelistbt5')) {
            console.log('SUCCESS: List found!');
        } else if (html.includes('没有任何记录') || html.includes('没有找到')) {
             console.log('SUCCESS: Search executed (No results found).');
        } else {
             console.log('FAILURE: Likely homepage or error.');
        }
    });
});

req.on('error', (e) => {
    console.error(`problem with request: ${e.message}`);
});

// Write data to request body
req.write(body);
req.end();
