
function htmlTable(data) {
    if (!Array.isArray(data) || data.length === 0) return '<p>No products found.</p>';

    let table = '<table border="1" cellpadding="5" cellspacing="0"><tr>';
    const headers = Object.keys(data[0]);

    headers.forEach(header => {
        table += `<th>${header}</th>`;
    });
    table += '</tr>';

    data.forEach(item => {
        table += '<tr>';
        headers.forEach(header => {
            table += `<td>${item[header]}</td>`;
        });
        table += '</tr>';
    });

    table += '</table>';
    return table;
}

module.exports=htmlTable