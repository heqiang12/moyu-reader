import axios from 'axios';

async function run() {
    try {
        const url = 'http://www.80zw.la';
        console.log(`Fetching ${url}...`);
        const response = await axios.get(url, {
            validateStatus: () => true
        });
        console.log('Status:', response.status);
        console.log('Headers:', response.headers);
        
        // Log Set-Cookie specifically
        if (response.headers['set-cookie']) {
            console.log('Set-Cookie:', response.headers['set-cookie']);
        } else {
            console.log('No Set-Cookie header found.');
        }
    } catch (e) {
        console.error(e);
    }
}

run();
