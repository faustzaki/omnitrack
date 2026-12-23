// Metro shim for 'react-native' (project files only — see metro.config.js).
// RN has no global default font: every Text that does not name a family falls back
// to the platform font. This injects the body family as the first style entry, so a
// component's own fontFamily (later in the array) still wins.
const React = require('react');
const RN = require('../node_modules/react-native');

const BODY = 'NunitoSans';

const withDefaultFont = (Base, label) => {
  const Wrapped = React.forwardRef((props, ref) => {
    const style = props.style ? [{ fontFamily: BODY }, props.style] : { fontFamily: BODY };
    return React.createElement(Base, { ...props, style, ref });
  });
  Wrapped.displayName = label;
  return Wrapped;
};

module.exports = {
  ...RN,
  Text: withDefaultFont(RN.Text, 'TextWithBodyFont'),
  TextInput: withDefaultFont(RN.TextInput, 'TextInputWithBodyFont'),
};
