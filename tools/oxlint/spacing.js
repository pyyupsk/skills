// Blank lines a careful writer leaves: around blocks and before the return.

const BLOCKS = new Set([
  'IfStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'SwitchStatement',
  'TryStatement',
  'BlockStatement',
  'LabeledStatement',
  'FunctionDeclaration',
  'ClassDeclaration',
]);

const unwrap = (statement) =>
  (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration') &&
  statement.declaration
    ? statement.declaration
    : statement;

// Ends in a braced body: `if (a) return;` does not, `if (a) { return; }` does.
function blockLike(statement, text) {
  const node = unwrap(statement);

  if (!BLOCKS.has(node.type)) {
    return false;
  }

  return text.slice(node.range[0], node.range[1]).trimEnd().endsWith('}');
}

const multiLine = (node, text) => text.slice(node.range[0], node.range[1]).includes('\n');

const padding = {
  meta: {
    type: 'layout',
    fixable: 'whitespace',
    docs: {
      description:
        'Put a blank line after a braced block, before a multi-line block, and before a return that is not the first statement.',
    },
    schema: [],
    messages: {
      after: 'Put a blank line after this block.',
      before: 'Put a blank line before this block.',
      return: 'Put a blank line before this return.',
    },
  },
  create(context) {
    const text = context.sourceCode.text;

    const blankBetween = (a, b) => /\n[ \t]*\n/.test(text.slice(a.range[1], b.range[0]));
    const sameLine = (a, b) => !text.slice(a.range[1], b.range[0]).includes('\n');

    const check = (statements) => {
      for (let index = 1; index < statements.length; index++) {
        const before = statements[index - 1];
        const statement = statements[index];

        if (blankBetween(before, statement) || sameLine(before, statement)) {
          continue;
        }

        let messageId = null;

        if (blockLike(before, text)) {
          messageId = 'after';
        } else if (statement.type === 'ReturnStatement') {
          messageId = 'return';
        } else if (blockLike(statement, text) && multiLine(statement, text)) {
          messageId = 'before';
        }

        if (!messageId) {
          continue;
        }

        context.report({
          node: statement,
          messageId,
          // At the end of the line, so a trailing comment stays with its statement.
          fix: (fixer) => {
            const eol = text.indexOf('\n', before.range[1]);

            return fixer.insertTextAfterRange([eol, eol], '\n');
          },
        });
      }
    };

    return {
      Program: (node) => check(node.body),
      BlockStatement: (node) => check(node.body),
      StaticBlock: (node) => check(node.body),
      SwitchCase: (node) => check(node.consequent),
    };
  },
};

export default {
  meta: { name: 'spacing' },
  rules: { padding },
};
