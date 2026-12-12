const SPACING_PREFIX = /^(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(.+)$/;
const CLASS_HELPERS = new Set(['cn', 'cva', 'clsx', 'twMerge', 'tv']);
const OVERLAP_NAME = /(Board|Kanban|CommentInput|Composer|Inbox|NotificationBell|Chat)/;
const RAW_HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_])/i;
const RAW_COLOUR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?!var\()/i;
const FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'use.typekit.net',
  'p.typekit.net',
  'fonts.adobe.com',
  'use.fontawesome.com',
  'kit.fontawesome.com',
  'fonts.bunny.net',
  'api.fontshare.com',
  'cdn.fontshare.com',
  'fast.fonts.net',
  'fonts.cdnfonts.com',
]);
const FONT_FILE = /\.(?:woff2?|ttf|otf|eot)(?:[?#]|$)/i;
const LUCIDE_SOURCES = new Set(['lucide-react', 'lucide-react-native']);
const HIDDEN_ATTRS = new Set(['aria-hidden', 'accessibilityElementsHidden', 'importantForAccessibility']);
const LARGE_TEXT = /^text-(?:2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|\[(?:2[4-9]|[3-9]\d|\d{3,})px\])$/;

export function spacingProblem(token) {
  const base = token.split(':').pop().replace(/^!/, '').replace(/^-/, '');
  const match = SPACING_PREFIX.exec(base);
  if (!match) return undefined;
  const value = match[1];
  let px;
  if (/^\d+(?:\.\d+)?$/.test(value)) px = Number(value) * 4;
  else {
    const arbitrary = /^\[(\d+(?:\.\d+)?)(px|rem)\]$/.exec(value);
    if (!arbitrary) return undefined;
    px = Number(arbitrary[1]) * (arbitrary[2] === 'rem' ? 16 : 1);
  }
  if (px % 8 === 0) return undefined;
  return px === 4 ? 'half-step' : 'off-grid';
}

export function isInlineGapToken(token) {
  const base = token.split(':').pop().replace(/^!/, '');
  return /^gap(?:-x|-y)?-1$/.test(base);
}

export function findThirdPartyFontHosts(text) {
  const found = [];
  for (const match of text.matchAll(/(?:https?:)?\/\/([a-z0-9.-]+\.[a-z]{2,})([^\s"'()<>]*)/gi)) {
    const host = match[1].toLowerCase();
    if ((FONT_HOSTS.has(host) || FONT_FILE.test(match[2] ?? '')) && !found.includes(host)) found.push(host);
  }
  return found;
}

function stringsIn(node, out = []) {
  if (!node) return out;
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') out.push({ node, value: node.value });
      break;
    case 'TemplateLiteral':
      for (const quasi of node.quasis) out.push({ node: quasi, value: quasi.value.cooked ?? '' });
      break;
    case 'JSXExpressionContainer':
      stringsIn(node.expression, out);
      break;
    case 'ConditionalExpression':
      stringsIn(node.consequent, out);
      stringsIn(node.alternate, out);
      break;
    case 'LogicalExpression':
    case 'BinaryExpression':
      stringsIn(node.left, out);
      stringsIn(node.right, out);
      break;
    case 'CallExpression':
      for (const arg of node.arguments) stringsIn(arg, out);
      break;
    case 'ArrayExpression':
      for (const element of node.elements) stringsIn(element, out);
      break;
    case 'ObjectExpression':
      for (const property of node.properties) {
        if (property.type !== 'Property') continue;
        if (property.key.type === 'Literal') stringsIn(property.key, out);
        stringsIn(property.value, out);
      }
      break;
    default:
  }
  return out;
}

function attr(opening, name) {
  return opening.attributes.find((a) => a.type === 'JSXAttribute' && a.name.type === 'JSXIdentifier' && a.name.name === name);
}

function calleeName(call) {
  if (call.callee.type === 'Identifier') return call.callee.name;
  if (call.callee.type === 'MemberExpression' && call.callee.property.type === 'Identifier') return call.callee.property.name;
  return undefined;
}

function rendersCopyKey(element) {
  if (element.openingElement.name.type === 'JSXIdentifier' && element.openingElement.name.name === 'Trans') return true;
  return element.children.some(
    (child) => child.type === 'JSXExpressionContainer' && child.expression.type === 'CallExpression' && calleeName(child.expression) === 't',
  );
}

const spacingGrid = {
  meta: {
    type: 'problem',
    messages: {
      offGrid: 'DS-008 / DST-009: "{{token}}" is not on the 8px grid.',
      halfStep: 'DS-008 / DST-009: "{{token}}" is the 4px half-step. Use it only for an inline gap on an element marked data-inline-gap.',
    },
    schema: [],
  },
  create(context) {
    function check(entries, allowHalfStep) {
      for (const { node, value } of entries) {
        for (const token of value.split(/\s+/).filter(Boolean)) {
          const problem = spacingProblem(token);
          if (problem === 'off-grid') context.report({ node, messageId: 'offGrid', data: { token } });
          if (problem === 'half-step' && !(allowHalfStep && isInlineGapToken(token))) context.report({ node, messageId: 'halfStep', data: { token } });
        }
      }
    }
    return {
      JSXAttribute(node) {
        if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'className' || !node.value) return;
        const inline = Boolean(attr(node.parent, 'data-inline-gap'));
        check(stringsIn(node.value), inline);
      },
      CallExpression(node) {
        const name = calleeName(node);
        if (!name || !CLASS_HELPERS.has(name)) return;
        if (context.sourceCode.getAncestors(node).some((a) => a.type === 'JSXAttribute')) return;
        check(node.arguments.flatMap((arg) => stringsIn(arg)), false);
      },
    };
  },
};

const noRawColour = {
  meta: {
    type: 'problem',
    messages: { raw: 'DS-010 / DST-011: raw colour "{{value}}". Use a token class or a token value.' },
    schema: [],
  },
  create(context) {
    function check(node, value) {
      const hit = RAW_HEX.exec(value) ?? RAW_COLOUR_FUNCTION.exec(value);
      if (hit) context.report({ node, messageId: 'raw', data: { value: hit[0] } });
    }
    return {
      Literal(node) {
        if (typeof node.value !== 'string' || node.parent.type === 'ImportDeclaration' || node.parent.type === 'ExportNamedDeclaration') return;
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? '');
      },
    };
  },
};

const lucideIconA11y = {
  meta: {
    type: 'problem',
    messages: {
      notHidden: 'DS-041 / DST-055: a lucide icon is hidden from assistive technology (aria-hidden, or accessibilityElementsHidden on native).',
      noLabel: 'DS-041 / DST-055: a status icon needs a text label next to it.',
    },
    schema: [],
  },
  create(context) {
    const icons = new Set();
    return {
      ImportDeclaration(node) {
        if (!LUCIDE_SOURCES.has(node.source.value)) return;
        for (const specifier of node.specifiers) icons.add(specifier.local.name);
      },
      JSXElement(node) {
        const opening = node.openingElement;
        if (opening.name.type !== 'JSXIdentifier' || !icons.has(opening.name.name)) return;
        if (!opening.attributes.some((a) => a.type === 'JSXAttribute' && a.name.type === 'JSXIdentifier' && HIDDEN_ATTRS.has(a.name.name))) {
          context.report({ node: opening, messageId: 'notHidden' });
        }
        if (!attr(opening, 'data-status-icon')) return;
        const container = node.parent;
        const siblings = container.type === 'JSXElement' || container.type === 'JSXFragment' ? container.children : [];
        const labelled = siblings.some((child) => {
          if (child === node) return false;
          if (child.type === 'JSXText') return child.value.trim() !== '';
          if (child.type === 'JSXExpressionContainer') return child.expression.type !== 'JSXEmptyExpression';
          if (child.type === 'JSXElement') {
            const name = child.openingElement.name;
            return !(name.type === 'JSXIdentifier' && icons.has(name.name));
          }
          return false;
        });
        if (!labelled) context.report({ node: opening, messageId: 'noLabel' });
      },
    };
  },
};

const noOverlapNames = {
  meta: {
    type: 'problem',
    messages: { overlap: 'DS-043 / DST-057: "{{name}}" overlaps a banned product shape (Board, Kanban, CommentInput, Composer, Inbox, NotificationBell, Chat).' },
    schema: [],
  },
  create(context) {
    function check(node, name) {
      if (OVERLAP_NAME.test(name)) context.report({ node, messageId: 'overlap', data: { name } });
    }
    const isStoryFile = /\.stories\.[cm]?[jt]sx?$/.test(context.filename);
    return {
      ExportNamedDeclaration(node) {
        const declaration = node.declaration;
        if (declaration) {
          if ((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id) check(declaration.id, declaration.id.name);
          if (declaration.type === 'VariableDeclaration') {
            for (const declarator of declaration.declarations) if (declarator.id.type === 'Identifier') check(declarator.id, declarator.id.name);
          }
          if (declaration.type === 'TSTypeAliasDeclaration' || declaration.type === 'TSInterfaceDeclaration') check(declaration.id, declaration.id.name);
        }
        for (const specifier of node.specifiers) {
          check(specifier, specifier.exported.type === 'Identifier' ? specifier.exported.name : String(specifier.exported.value));
        }
      },
      ExportDefaultDeclaration(node) {
        const declaration = node.declaration;
        if ((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id) check(declaration.id, declaration.id.name);
      },
      Property(node) {
        if (!isStoryFile && !(node.parent.parent.type === 'ExportDefaultDeclaration')) return;
        const key = node.key.type === 'Identifier' ? node.key.name : node.key.value;
        if (key === 'title' && node.value.type === 'Literal' && typeof node.value.value === 'string') {
          for (const segment of node.value.value.split('/')) check(node.value, segment.replace(/\s+/g, ''));
        }
      },
    };
  },
};

const noCopyTrackingOrCase = {
  meta: {
    type: 'problem',
    messages: {
      forbidden: 'DS-059 / DST-079: "{{token}}" on copy text. Indic scripts break with letter-spacing and case transforms. Mark codes data-latin-only.',
    },
    schema: [],
  },
  create(context) {
    return {
      JSXElement(node) {
        const opening = node.openingElement;
        if (attr(opening, 'data-latin-only') || !rendersCopyKey(node)) return;
        const classNames = attr(opening, 'className');
        const classTokens = classNames?.value ? stringsIn(classNames.value).flatMap((s) => s.value.split(/\s+/).filter(Boolean)) : [];
        const bases = classTokens.map((t) => t.split(':').pop());
        const latinLarge = attr(opening, 'data-script')?.value?.value === 'latin' && bases.some((b) => LARGE_TEXT.test(b));
        for (const token of classTokens) {
          const base = token.split(':').pop();
          if (base === 'tracking-tight' && latinLarge) continue;
          if (/^tracking-/.test(base) || /^(?:uppercase|lowercase|capitalize|small-caps)$/.test(base)) {
            context.report({ node: opening, messageId: 'forbidden', data: { token } });
          }
        }
        const style = attr(opening, 'style');
        const object = style?.value?.type === 'JSXExpressionContainer' ? style.value.expression : undefined;
        if (object?.type === 'ObjectExpression') {
          for (const property of object.properties) {
            if (property.type !== 'Property' || property.key.type !== 'Identifier') continue;
            const name = property.key.name;
            const smallCaps = name === 'fontVariant' && stringsIn(property.value).some((s) => s.value === 'small-caps');
            if (name === 'letterSpacing' || name === 'textTransform' || smallCaps) context.report({ node: property, messageId: 'forbidden', data: { token: name } });
          }
        }
      },
    };
  },
};

const noThirdPartyFontHost = {
  meta: {
    type: 'problem',
    messages: { host: 'DS-009 / DST-081: third-party font host "{{host}}". Fonts are self-hosted.' },
    schema: [],
  },
  create(context) {
    function check(node, value) {
      for (const host of findThirdPartyFontHosts(value)) context.report({ node, messageId: 'host', data: { host } });
    }
    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? '');
      },
    };
  },
};

const noTaskWord = {
  meta: {
    type: 'suggestion',
    messages: { task: 'DS-074 / DST-094: "task" is not a field word. Say "job" for one typed action (Appendix G).' },
    schema: [],
  },
  create(context) {
    function check(node, value) {
      if (/\btasks?\b/i.test(value)) context.report({ node, messageId: 'task' });
    }
    return {
      Literal(node) {
        if (typeof node.value !== 'string' || node.parent.type === 'ImportDeclaration' || node.parent.type === 'ExportAllDeclaration') return;
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? '');
      },
      JSXText(node) {
        check(node, node.value);
      },
    };
  },
};

export const gearlivoPlugin = {
  meta: { name: 'gearlivo' },
  rules: {
    'spacing-grid': spacingGrid,
    'no-raw-colour': noRawColour,
    'lucide-icon-a11y': lucideIconA11y,
    'no-overlap-names': noOverlapNames,
    'no-copy-tracking-or-case': noCopyTrackingOrCase,
    'no-third-party-font-host': noThirdPartyFontHost,
    'no-task-word': noTaskWord,
  },
};
