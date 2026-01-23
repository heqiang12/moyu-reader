
import { JSONPath } from 'jsonpath-plus';

const data = [
  { id: 1, title: 'foo' },
  { id: 2, title: 'bar' }
];

const rules = ['$', '$.*', '$[*]', '@.'];

rules.forEach(rule => {
   try {
       const res = JSONPath({path: rule, json: data, wrap: false});
       console.log(`Rule: "${rule}" -> Result Type: ${Array.isArray(res) ? 'Array' : typeof res}, Length: ${res?.length}, First:`, res?.[0]);
   } catch(e) { console.log(`Rule: "${rule}" -> Error: ${e.message}`); }
});
