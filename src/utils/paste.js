import * as $ from './dom';

const HTML_ATTRIBUTE = 'data-tc-html';
const PARAGRAPH_BREAK = '<hr>';
const BLOCK_ELEMENTS = 'p, div, h1, h2, h3, h4, h5, h6, li, pre, blockquote, table, tr, th, td';

/**
 * Sanitizer rule for pasted cells
 *
 * Editor.js strips paragraphs, line breaks and formatting from pasted cells before onPaste is called,
 * therefore the original HTML is kept in an attribute.
 *
 * @param {HTMLTableCellElement} cell
 * @returns {object} allowed attributes
 */
export function keepCellHtml(cell) {
  if (!cell.hasAttribute(HTML_ATTRIBUTE)) {
    cell.setAttribute(HTML_ATTRIBUTE, cell.innerHTML);
  }

  return {
    [HTML_ATTRIBUTE]: true,
    colspan: true,
    rowspan: true,
  };
}

/**
 * Sanitizer rules for the content of pasted cells, tags without own attribute rules lose all attributes
 *
 * @param {object} [rules] - sanitizer rules of the tool
 * @returns {object}
 */
export function getPasteRules(rules = {}) {
  const entries = Object.entries(rules).map(([tag, rule]) => [tag, rule === true ? {} : rule]);

  return { br: {}, ...Object.fromEntries(entries) };
}

/**
 * Converts the content of a pasted cell to paragraph blocks
 *
 * @param {HTMLTableCellElement} cell
 * @param {function(string): string} sanitize
 * @returns {Array<object>}
 */
function getParagraphs(cell, sanitize) {
  const html = cell.getAttribute(HTML_ATTRIBUTE) ?? '';
  const { body } = new DOMParser().parseFromString(html, 'text/html');

  body.querySelectorAll(BLOCK_ELEMENTS).forEach((block) => {
    block.replaceWith($.make('hr'), ...block.childNodes, $.make('hr'));
  });

  const texts = body.innerHTML
    .split(PARAGRAPH_BREAK)
    .map((text) => sanitize(text)
      .replace(/[ \t\r\n]+/g, ' ')
      .replace(/ ?<br> ?/g, '<br>')
      .replace(/^( |<br>)+|( |<br>)+$/g, '')
    )
    .filter((text) => $.make('p', undefined, { innerHTML: text }).textContent.trim());

  return (texts.length ? texts : ['']).map((text) => ({
    id: $.generateRandomKey(),
    type: 'paragraph',
    data: { text },
  }));
}

/**
 * Converts a pasted HTML table to table data
 *
 * @param {HTMLTableElement} table
 * @param {function(string): string} sanitize
 * @returns {Array<object>}
 */
export function getPastedContent(table, sanitize) {
  // Word and Excel append a row without height that only defines the column widths
  const rows = Array.from(table.rows).filter((row) => row.getAttribute('height') !== '0');

  return rows.map((row, rowIndex) => ({
    id: $.generateRandomKey(),
    content: Array.from(row.cells).map((cell) => {
      const cellData = {
        id: $.generateRandomKey(),
        content: getParagraphs(cell, sanitize),
      };
      // A rowspan of 0 reaches to the last row
      const rowspan = Math.min(cell.rowSpan || rows.length, rows.length - rowIndex);

      if (cell.tagName === 'TH' || row.parentElement.tagName === 'THEAD') {
        cellData.heading = true;
      }
      if (rowspan > 1) {
        cellData.rowspan = rowspan;
      }
      if (cell.colSpan > 1) {
        cellData.colspan = cell.colSpan;
      }

      return cellData;
    }),
  }));
}
