import { LegadoEngine } from './legado_engine';
import { BookSource } from './types';

interface TestCase {
    name: string;
    source: BookSource;
    mockData: {
        search: string;
        toc: string;
        content: string;
    };
    expected: {
        searchCount: number;
        firstBookName: string;
        chapterCount: number;
        firstChapterName: string;
        contentSnippet: string;
    };
}

const TEST_CASES: TestCase[] = [
    {
        name: 'Standard CSS Source',
        source: {
            bookSourceUrl: 'http://test-css.com',
            bookSourceName: 'Test CSS',
            ruleSearch: {
                bookList: '.book-item',
                name: 'h3@text',
                author: '.author@text',
                bookUrl: 'a@href',
                lastChapter: '.latest@text'
            },
            ruleToc: {
                chapterList: '#chapters li a',
                chapterName: 'text',
                chapterUrl: 'href'
            },
            ruleContent: {
                content: '#content@text'
            }
        },
        mockData: {
            search: `<html><body>
                <div class="book-item">
                    <h3>CSS Book 1</h3>
                    <div class="author">Author A</div>
                    <a href="/book/1">Link</a>
                    <span class="latest">Ch. 10</span>
                </div>
            </body></html>`,
            toc: `<html><body>
                <ul id="chapters">
                    <li><a href="/read/1/1">Chapter 1</a></li>
                    <li><a href="/read/1/2">Chapter 2</a></li>
                </ul>
            </body></html>`,
            content: `<html><body><div id="content">This is CSS content.</div></body></html>`
        },
        expected: {
            searchCount: 1,
            firstBookName: 'CSS Book 1',
            chapterCount: 2,
            firstChapterName: 'Chapter 1',
            contentSnippet: 'This is CSS content.'
        }
    },
    {
        name: 'XPath Source',
        source: {
            bookSourceUrl: 'http://test-xpath.com',
            bookSourceName: 'Test XPath',
            ruleSearch: {
                bookList: '@xpath://item',
                name: '@xpath:title/text()',
                author: '@xpath:author/text()',
                bookUrl: '@xpath:url/text()',
                lastChapter: '@xpath:latest/text()'
            },
            ruleToc: {
                chapterList: '//chapter', // Implicit XPath
                chapterName: 'title/text()', // Relative XPath
                chapterUrl: 'link/text()'
            },
            ruleContent: {
                content: '@xpath://text'
            }
        },
        mockData: {
            search: `<books>
                <item>
                    <title>XPath Book 1</title>
                    <author>Author X</author>
                    <url>/book/x1</url>
                    <latest>Ch. X</latest>
                </item>
            </books>`,
            toc: `<toc>
                <chapter><title>XChapter 1</title><link>/read/x1</link></chapter>
                <chapter><title>XChapter 2</title><link>/read/x2</link></chapter>
            </toc>`,
            content: `<page><text>This is XPath content.</text></page>`
        },
        expected: {
            searchCount: 1,
            firstBookName: 'XPath Book 1',
            chapterCount: 2,
            firstChapterName: 'XChapter 1',
            contentSnippet: 'This is XPath content.'
        }
    },
    {
        name: 'JSON Source',
        source: {
            bookSourceUrl: 'http://test-json.com',
            bookSourceName: 'Test JSON',
            ruleSearch: {
                bookList: '$.data.books[*]',
                name: '$.name',
                author: '$.writer',
                bookUrl: '$.id', 
                lastChapter: '$.latest'
            },
            ruleToc: {
                chapterList: '$.chapters[*]',
                chapterName: '$.t',
                chapterUrl: '$.u'
            },
            ruleContent: {
                content: '$.txt'
            }
        },
        mockData: {
            search: JSON.stringify({
                data: {
                    books: [
                        { name: "JSON Book 1", writer: "Author J", id: "101", latest: "Ch. J" }
                    ]
                }
            }),
            toc: JSON.stringify({
                chapters: [
                    { t: "JChapter 1", u: "/read/j1" },
                    { t: "JChapter 2", u: "/read/j2" }
                ]
            }),
            content: JSON.stringify({
                txt: "This is JSON content."
            })
        },
        expected: {
            searchCount: 1,
            firstBookName: 'JSON Book 1',
            chapterCount: 2,
            firstChapterName: 'JChapter 1',
            contentSnippet: 'This is JSON content.'
        }
    }
];

async function runTests() {
    console.log('=== Starting Legado Engine Verification Suite ===\n');
    let passed = 0;
    let failed = 0;

    for (const test of TEST_CASES) {
        console.log(`--- Testing: ${test.name} ---`);
        const engine = new LegadoEngine(test.source);

        // Setup Mock Adapter
        engine.setMockAdapter((url) => {
            if (url.includes('test-css') && !url.includes('book') && !url.includes('read')) return test.mockData.search; // Home/Search
            if (url.includes('test-xpath') && !url.includes('book') && !url.includes('read')) return test.mockData.search;
            if (url.includes('test-json') && !url.includes('read')) return test.mockData.search; // JSON search usually returns list

            // Heuristic for TOC (book/...)
            if (url.includes('/book/') || url.includes('101')) return test.mockData.toc;
            
            // Heuristic for Content (read/...)
            if (url.includes('/read/')) return test.mockData.content;

            return null; 
        });

        try {
            // 1. Search
            console.log('1. Searching...');
            const books = await engine.search('any');
            
            if (books.length !== test.expected.searchCount) {
                throw new Error(`Search count mismatch. Expected ${test.expected.searchCount}, got ${books.length}`);
            }
            if (books[0].name !== test.expected.firstBookName) {
                throw new Error(`First book name mismatch. Expected "${test.expected.firstBookName}", got "${books[0].name}"`);
            }
            console.log('   [PASS] Search OK');

            // 2. TOC
            console.log('2. Fetching TOC...');
            // In JSON test, ID is 101, so we pretend url is 101 or constructed url
            const bookUrl = books[0].url; 
            const chapters = await engine.getToc(bookUrl);
            
            if (chapters.length !== test.expected.chapterCount) {
                throw new Error(`Chapter count mismatch. Expected ${test.expected.chapterCount}, got ${chapters.length}`);
            }
            if (chapters[0].name !== test.expected.firstChapterName) {
                throw new Error(`First chapter name mismatch. Expected "${test.expected.firstChapterName}", got "${chapters[0].name}"`);
            }
            console.log('   [PASS] TOC OK');

            // 3. Content
            console.log('3. Fetching Content...');
            const content = await engine.getContent(chapters[0].url);
            if (!content || !content.includes(test.expected.contentSnippet)) {
                throw new Error(`Content mismatch. Expected to contain "${test.expected.contentSnippet}", got "${content?.substring(0, 50)}..."`);
            }
            console.log('   [PASS] Content OK');

            passed++;
        } catch (e: any) {
            console.error(`   [FAIL] ${e.message}`);
            failed++;
        }
        console.log('');
    }

    console.log(`=== Test Summary: ${passed} Passed, ${failed} Failed ===`);
    if (failed > 0) process.exit(1);
}

runTests().catch(e => console.error(e));
