
import axios from 'axios';

const sites = [
    'https://jsonplaceholder.typicode.com/posts',
    'https://example.com',
    'https://www.baidu.com' 
];

async function probe() {
    for (const site of sites) {
        console.log(`Probing ${site}...`);
        try {
            const res = await axios.get(site, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                },
                timeout: 5000
            });
            console.log(`[SUCCESS] ${site} - Status: ${res.status}, Length: ${res.data.length}`);
        } catch (e: any) {
            console.log(`[FAILED] ${site} - ${e.message}`);
        }
    }
}

probe();
