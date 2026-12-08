/* DAX social: forced profile setup, unique @username, People (requests/contacts/find), @mention a contact's AI. */
(function () {
  'use strict';
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));


  var $ = function (s, r) { return (r || document).querySelector(s) };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) };
  function api(path, body) {
    var o = body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(path, o).then(function (r) { return r.json().catch(function () { return {} }).then(function (j) { return { ok: r.ok, st: r.status, j: j } }) }).catch(function () { return { ok: false, st: 0, j: { error: 'Network error' } } });
  }
  function sxAccs() { try { return JSON.parse(localStorage.getItem('sx.accs') || '[]') } catch (e) { return [] } }
  function sxAccSave(a) { try { localStorage.setItem('sx.accs', JSON.stringify(a.slice(-8))) } catch (e) { } }
  function sxAccAdd(u, tok) { if (!u || !/^[a-f0-9]{64}$/.test(tok || '')) return; sxAccSave(sxAccs().filter(function (x) { return x.u !== u }).concat([{ u: u, tok: tok }])) }
  function sxAccDel(u) { sxAccSave(sxAccs().filter(function (x) { return x.u !== u })) }
  try { // remember every login on this device for the account switcher (tokens stay on this device only)
    var _fetch = window.fetch;
    window.fetch = function (uu, oo) {
      return _fetch.apply(this, arguments).then(function (r) {
        try { if (r.ok && /\/api\/auth\/(login|register)/.test(String(uu))) r.clone().json().then(function (jj) { if (jj && jj.token && jj.user && jj.user.name) sxAccAdd(jj.user.name, jj.token) }).catch(function () { }) } catch (e) { }
        return r;
      });
    };
  } catch (e) { }
  var css = '.sx-ov{position:fixed;inset:0;z-index:9000;background:var(--s1);color:var(--tx);overflow:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}' +
    '.sx-card{width:100%;max-width:470px;padding:calc(env(safe-area-inset-top) + 8px) 0 40px}' +
    '.sx-gate{padding:calc(env(safe-area-inset-top) + 28px) 24px 40px}.sx-gate h1{font:600 24px/1.2 inherit;text-align:center;margin:10px 0 6px;letter-spacing:-.2px}.sx-sub{color:var(--mut);font-size:14px;text-align:center;margin:0 0 22px;line-height:1.4}' +
    '.sx-logo{display:block;width:44px;height:44px;margin:0 auto;border-radius:12px}' +
    '.sx-f{margin:0 0 12px}.sx-f label{display:block;font-size:12px;font-weight:600;color:var(--mut);margin:0 0 4px 2px}.sx-f input,.sx-f textarea{width:100%;border:1px solid var(--line);background:var(--s2);border-radius:10px;padding:12px 13px;font-size:15px;outline:none;color:var(--tx);font-family:inherit}' +
    '.sx-f input:focus,.sx-f textarea:focus{border-color:var(--mut);background:var(--s1)}.sx-hint{font-size:12.5px;margin-top:5px;min-height:16px;color:var(--mut)}.sx-hint.ok{color:#4E7A0A}.sx-hint.bad{color:#ed4956}' +
    '.sx-chips{display:flex;gap:8px;flex-wrap:wrap}.sx-chip{padding:9px 16px;border-radius:999px;border:1px solid var(--line);background:var(--s1);font-size:14px;font-weight:600;color:var(--tx)}.sx-chip.on{background:var(--tx);border-color:var(--tx);color:#fff}' +
    '.sx-btn{width:100%;border-radius:10px;padding:12px;font-size:14.5px;font-weight:600;background:var(--ac);color:#fff;margin-top:8px;border:0}.sx-btn[disabled]{opacity:.5}.sx-btn.sec{background:var(--s2);color:var(--tx)}.sx-btn.sm{width:auto;padding:7px 16px;font-size:13.5px;margin:0;border-radius:8px}' +
    '.sx-dpw{display:flex;flex-direction:column;align-items:center;gap:10px;margin:0 0 20px}.sx-dpr{padding:3px;border-radius:50%;background:linear-gradient(45deg,var(--ac2),var(--ac),var(--ac2),var(--ac2),var(--ac))}.sx-dp{width:96px;height:96px;border-radius:50%;background:var(--s2) center/cover;display:grid;place-items:center;color:var(--mut);font-size:13px;border:3px solid var(--s1)}' +
    '.sx-dob{display:flex;gap:8px}.sx-sel{position:relative;flex:1}.sx-sel.wide{flex:1.7}.sx-sel select{width:100%;appearance:none;-webkit-appearance:none;border:1px solid var(--line);background:var(--s2);border-radius:10px;padding:12px 26px 12px 12px;font-size:15px;color:var(--tx);font-family:inherit;outline:none}.sx-sel:after{content:"";position:absolute;right:12px;top:50%;width:7px;height:7px;border:solid var(--mut);border-width:0 2px 2px 0;transform:translateY(-70%) rotate(45deg);pointer-events:none}.sx-sel select:focus{border-color:var(--ac);background:var(--s1)}'+
    '.sx-link{background:none;border:0;color:var(--ac);font-weight:600;font-size:14px;padding:4px}' +
    '.sx-top{display:flex;align-items:center;gap:8px;padding:6px 12px;border-bottom:1px solid var(--s2);position:sticky;top:0;background:var(--s1);z-index:2}.sx-top b{font-size:17px;flex:1;text-align:center;font-weight:700}.sx-x{width:38px;height:38px;border-radius:50%;font-size:26px;line-height:1;color:var(--tx)}' +
    '.sx-head{display:flex;align-items:center;gap:22px;padding:18px 18px 6px}.sx-head .sx-ring{flex:none}.sx-stats{display:flex;flex:1;justify-content:space-around;text-align:center}.sx-stats b{display:block;font-size:17px}.sx-stats span{font-size:13px;color:var(--mut)}' +
    '.sx-bio{padding:4px 18px 12px;font-size:14px;line-height:1.35}.sx-bio b{display:block;font-size:14.5px}.sx-bio .sx-pill{display:inline-block;margin-top:4px;padding:2px 10px;border-radius:999px;background:var(--s2);font-size:12px;color:var(--tx);text-transform:capitalize}.sx-igbio{padding:2px 18px 10px;font-size:14px;line-height:1.35;white-space:pre-line;color:var(--tx);overflow-wrap:anywhere}' +
    '.sx-acts2{display:flex;gap:8px;padding:0 18px 14px}.sx-acts2 .sx-btn{margin:0;flex:1}' +
    '.sx-tabs{display:flex;border-top:1px solid var(--line);border-bottom:1px solid var(--s2);margin:0}.sx-tab{flex:1;padding:12px 6px;font-size:13px;font-weight:600;letter-spacing:.3px;text-transform:uppercase;color:var(--mut);border-top:1px solid transparent;margin-top:-1px;position:relative}.sx-tab.on{color:var(--tx);border-top-color:var(--tx)}.sx-n{display:inline-block;min-width:18px;padding:0 5px;margin-left:5px;border-radius:9px;background:#ed4956;color:#fff;font-size:11.5px;line-height:18px}' +
    '.sx-list{padding:6px 0}.sx-row{display:flex;align-items:center;gap:12px;padding:9px 16px}.sx-ring{padding:2px;border-radius:50%;background:linear-gradient(45deg,var(--ac2),var(--ac),var(--ac2),var(--ac2),var(--ac));flex:none;display:block}.sx-ring.off{background:var(--line)}.sx-av{width:48px;height:48px;border-radius:50%;background:var(--s2) center/cover;flex:none;display:grid;place-items:center;font-weight:700;color:var(--mut);border:2px solid var(--s1)}' +
    '.sx-who{flex:1;min-width:0}.sx-who b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14.5px}.sx-who small{color:var(--mut);font-size:13px}.sx-acts{display:flex;gap:6px}.sx-empty{color:var(--mut);text-align:center;padding:36px 20px;font-size:14px;line-height:1.45}.sx-empty i{display:block;font-style:normal;font-size:32px;margin-bottom:6px}' +
    '.sx-sw{display:flex;align-items:center;gap:12px;background:var(--s2);border:1px solid var(--s2);border-radius:12px;padding:11px 13px;margin:0 16px 12px}.sx-sw span{flex:1;font-size:13px;color:var(--tx);line-height:1.35}.sx-sw input{width:20px;height:20px;accent-color:var(--ac)}' +
    '.sx-sec{font-size:13px;font-weight:600;color:var(--mut);padding:14px 16px 4px}.sx-srch{margin:12px 16px 4px}.sx-srch input{width:100%;border:0;background:var(--s2);border-radius:10px;padding:11px 14px;font-size:15px;outline:none}' +
    '.sx-kv{display:flex;justify-content:space-between;gap:12px;padding:12px 18px;border-top:1px solid var(--s2);font-size:14px}.sx-kv span:first-child{color:var(--mut)}.sx-kv span:last-child{text-align:right;overflow-wrap:anywhere}.sx-pad{padding:0 18px}' +
    '#sx-pop{position:fixed;z-index:8000;left:12px;right:12px;max-width:420px;background:var(--s1);border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.14);overflow:hidden}.sx-pi{display:flex;align-items:center;gap:10px;padding:9px 12px;width:100%;text-align:left}.sx-pi:hover,.sx-pi.on{background:var(--s2)}.sx-pi .sx-av{width:32px;height:32px;font-size:13px}' +
    '.m.bot .sx-tag{font:600 12px system-ui,sans-serif;color:var(--ac2);margin:0 0 4px;display:block}.sx-bd{white-space:pre-wrap;overflow-wrap:anywhere}.sx-dot{position:absolute;top:6px;right:8px;min-width:17px;height:17px;border-radius:9px;background:#ed4956;color:#fff;font-size:11px;line-height:17px;text-align:center;padding:0 4px}#d-people{position:relative}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var gcss = 'html body button{-webkit-tap-highlight-color:transparent;transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .25s ease,background-color .25s ease,opacity .2s ease,filter .2s ease}' +
    'html body button:not(:disabled):active{transform:scale(.955);filter:brightness(.97)}' +
    '@media (hover:hover){html body button:not(:disabled):hover{filter:brightness(1.03)}}' +
    'html body .ib,html body .cplus,html body .dbtn,html body .sx-x,html body .sx-chip,html body .sx-btn.sec,html body .sx-tab,html body #model{-webkit-backdrop-filter:blur(14px) saturate(160%);backdrop-filter:blur(14px) saturate(160%);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -1px 0 rgba(0,0,0,.04),0 1px 2px rgba(0,0,0,.05)}' +
    'html body .sx-btn.sec,html body .sx-chip:not(.on){background:rgba(120,120,128,.13)}' +
    'html body .sx-btn:not(.sec){position:relative;overflow:hidden;background-image:linear-gradient(180deg,rgba(255,255,255,.38) 0,rgba(255,255,255,.06) 48%,rgba(255,255,255,0) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(0,0,0,.12),0 4px 14px rgba(0,149,246,.28)}' +
    'html body .sx-btn:not(.sec)::after{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent);transform:skewX(-18deg);opacity:0;pointer-events:none}' +
    'html body .sx-btn:not(.sec):not(:disabled):active::after{opacity:1;left:130%;transition:left .55s ease,opacity .1s}' +
    'html body .sx-chip.on{box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 3px 10px rgba(0,0,0,.18)}' +
    'html body .sx-tab{box-shadow:none;background:none}' +
    '@media (prefers-reduced-motion:reduce){html body button{transition:none}html body button:not(:disabled):active{transform:none}html body .sx-btn::after{display:none}}';
  var gs = document.createElement('style'); gs.id = 'sx-glass'; gs.textContent = gcss; document.head.appendChild(gs);

  var v2 = '@keyframes sxUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes sxFade{from{opacity:0}to{opacity:1}}' +
    'html body #sx-gate{background:radial-gradient(120% 60% at 50% 0,var(--s2) 0,var(--s2) 38%,#fff 70%);animation:sxFade .25s ease both}' +
    'html body .sx-gate{padding:calc(env(safe-area-inset-top) + 20px) 18px 0;max-width:440px;display:flex;flex-direction:column;min-height:100%}' +
    'html body .sx-gate .sx-logo{width:34px;height:34px;border-radius:10px;margin:0 0 14px;box-shadow:0 4px 14px rgba(0,0,0,.12)}' +
    'html body .sx-gate h1{font:800 30px/1.1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:left;margin:0 0 8px;letter-spacing:-.8px;color:var(--tx)}' +
    'html body .sx-gate .sx-sub{text-align:left;font-size:15px;line-height:1.45;color:var(--mut);margin:0 0 22px}' +
    'html body .sx-gate>*{animation:sxUp .45s cubic-bezier(.2,.8,.2,1) both}html body .sx-gate>*:nth-child(2){animation-delay:.04s}html body .sx-gate>*:nth-child(3){animation-delay:.08s}html body .sx-gate>*:nth-child(4){animation-delay:.12s}html body .sx-gate>*:nth-child(5){animation-delay:.16s}html body .sx-gate>*:nth-child(6){animation-delay:.2s}html body .sx-gate>*:nth-child(7){animation-delay:.24s}html body .sx-gate>*:nth-child(8){animation-delay:.28s}html body .sx-gate>*:nth-child(9){animation-delay:.32s}' +
    'html body .sx-gate .sx-dpw{background:var(--s1);border-radius:24px;padding:22px 16px 16px;margin:0 0 14px;box-shadow:0 1px 0 rgba(0,0,0,.03),0 10px 30px rgba(60,20,120,.08);gap:6px;position:relative}' +
    'html body .sx-gate .sx-dpr{padding:4px;position:relative;cursor:pointer;box-shadow:0 8px 24px rgba(214,41,118,.28)}html body .sx-gate .sx-dp{width:112px;height:112px;font-size:14px;font-weight:600;border-width:4px;background-color:var(--s2);color:var(--mut)}' +
    'html body .sx-gate .sx-dpr:after{content:"+";position:absolute;right:2px;bottom:4px;width:34px;height:34px;border-radius:50%;background:var(--ac);color:#fff;font:400 24px/32px system-ui;text-align:center;border:3px solid var(--s1);box-shadow:0 3px 10px rgba(0,149,246,.4)}' +
    'html body .sx-gate .sx-link{font-size:15px;font-weight:700;color:var(--ac)}html body .sx-gate .sx-dpw .sx-hint{margin:0;min-height:0}' +
    'html body .sx-gate .sx-f{position:relative;margin:0 0 10px;background:var(--s1);border-radius:18px;box-shadow:0 1px 0 rgba(0,0,0,.03),0 6px 20px rgba(60,20,120,.06);padding:0;transition:box-shadow .2s}' +
    'html body .sx-gate .sx-f:focus-within{box-shadow:0 0 0 2px var(--ac),0 8px 24px rgba(128,185,24,.15)}' +
    'html body .sx-gate .sx-f>label{position:absolute;left:16px;top:10px;margin:0;font-size:11.5px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:var(--mut);pointer-events:none}' +
    'html body .sx-gate .sx-f input:not([type=hidden]),html body .sx-gate .sx-f textarea{border:0;background:transparent;border-radius:18px;padding:30px 16px 11px;font-size:17px;line-height:1.25;color:var(--tx);min-height:62px;resize:none;box-shadow:none}' +
    'html body .sx-gate .sx-f textarea{display:block;min-height:86px}html body .sx-gate .sx-f input::placeholder,html body .sx-gate .sx-f textarea::placeholder{color:var(--mut)}' +
    'html body .sx-gate .sx-f .sx-hint{padding:0 16px 12px;margin:-4px 0 0;font-size:12.5px;line-height:1.4;min-height:0}html body .sx-gate .sx-f .sx-hint:empty{display:none}' +
    'html body .sx-gate .sx-f.sx-dobf{padding:30px 10px 4px}html body .sx-gate .sx-dobf>label{left:16px}html body .sx-gate .sx-dobf .sx-hint{padding:6px 6px 10px;margin:0}' +
    'html body .sx-gate .sx-dob{gap:8px}html body .sx-gate .sx-sel select{border:0;background:var(--s2);border-radius:14px;padding:0 28px 0 14px;height:48px;font-size:16px;font-weight:600;color:var(--tx)}html body .sx-gate .sx-sel select:focus{background:var(--s2);box-shadow:0 0 0 2px var(--ac)}' +
    'html body .sx-gate .sx-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:34px 10px 12px}html body .sx-gate .sx-catf>label{top:12px}' +
    'html body .sx-gate .sx-chip{padding:13px 4px;border-radius:14px;border:0;background:var(--s2);font-size:14.5px;font-weight:700;color:var(--s2);box-shadow:none;position:relative;transition:all .22s cubic-bezier(.2,.8,.2,1)}' +
    'html body .sx-gate .sx-chip:not(.on){background:var(--s2)}html body .sx-gate .sx-chip.on{background:linear-gradient(135deg,var(--ac),var(--ac));color:#fff;box-shadow:0 6px 16px rgba(128,185,24,.35);transform:translateY(-1px)}html body .sx-gate .sx-chip.on:before{content:"\\2713";margin-right:5px;font-weight:800}' +
    'html body .sx-gate .sx-bar{position:sticky;bottom:0;margin:auto -18px 0;padding:12px 18px calc(env(safe-area-inset-bottom) + 14px);background:linear-gradient(180deg,rgba(244,248,230,0),rgba(244,248,230,.92) 26%,#F4F8E6);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);z-index:3}' +
    'html body .sx-gate .sx-bar .sx-hint{text-align:center;margin:0 0 8px;min-height:0}html body .sx-gate .sx-bar .sx-hint:empty{display:none}' +
    'html body .sx-gate .sx-btn{margin:0;height:56px;border-radius:18px;font-size:17px;font-weight:700;letter-spacing:.1px;background-color:var(--ac);background-image:linear-gradient(135deg,var(--ac),var(--ac));box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 10px 24px rgba(128,185,24,.38)}' +
    'html body .sx-top{padding:10px 12px;background:var(--s1);border-bottom:1px solid var(--s2)}html body .sx-top b{font-size:18px;font-weight:800;letter-spacing:-.3px}' +
    'html body #sx-panel .sx-card{animation:sxUp .3s cubic-bezier(.2,.8,.2,1) both}html body .sx-head{padding:22px 20px 8px;gap:24px}html body .sx-stats b{font-size:20px;font-weight:800}html body .sx-stats span{font-size:13px;font-weight:500}' +
    'html body .sx-bio{padding:6px 20px 14px}html body .sx-bio b{font-size:16px;font-weight:800}html body .sx-bio .sx-pill{background:linear-gradient(135deg,var(--s2),var(--s2));color:var(--ac);font-weight:700;padding:3px 12px}' +
    'html body .sx-sw{background:var(--s2);border:0;border-radius:16px;padding:13px 14px;margin:0 18px 14px}' +
    'html body .sx-tabs{border-top:0;border-bottom:1px solid var(--s2);margin:0 0 4px}html body .sx-tab{font-size:12.5px;padding:14px 6px;border-top:0;margin-top:0;color:var(--mut);font-weight:700}html body .sx-tab.on{color:var(--tx);box-shadow:inset 0 -2px 0 var(--tx)}' +
    'html body .sx-row{padding:10px 18px;transition:background .15s}html body .sx-row:active{background:var(--s2)}html body .sx-av{width:54px;height:54px}html body .sx-who b{font-size:15.5px;font-weight:700}html body .sx-who small{font-size:13.5px}' +
    'html body .sx-srch input{background:var(--s2);border-radius:14px;padding:14px 16px;font-size:16px}html body .sx-btn.sm{border-radius:12px;padding:9px 18px;font-weight:700}html body .sx-acts2 .sx-btn{height:46px;border-radius:14px}' +
    'html body .sx-acts{flex:none}html body .sx-acts .sx-btn.sm{padding:8px 13px;font-size:13.5px}html body .sx-who small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    'html body .sx-dpbt{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}html body .sx-dpd{font:11px/1.4 ui-monospace,Menlo,monospace;color:var(--mut);text-align:left;max-width:100%;word-break:break-word;white-space:pre-wrap}html body .sx-fo{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;cursor:pointer;z-index:2;font-size:0;border-radius:50%}html body button.sx-link{background:none;border:0;color:var(--ac);font:700 15px -apple-system,Roboto,sans-serif;cursor:pointer;padding:8px 12px}html body .sx-fi{position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none}html body label.sx-link{display:inline-block;cursor:pointer;padding:6px 10px;-webkit-tap-highlight-color:transparent}html body label.sx-dpr{display:block}' +
    '@media (prefers-reduced-motion:reduce){html body .sx-gate>*,html body #sx-panel .sx-card,html body #sx-gate{animation:none}html body .sx-gate .sx-chip{transition:none}}';
  var vs = document.createElement('style'); vs.id = 'sx-v2'; vs.textContent = v2; document.head.appendChild(vs);

  /* ---------- desktop (>=900px): Claude-style pass over the main app ---------- */
  var v3 = '@media (min-width:900px){' +
    'html body #drawer{width:288px}' +
    'html body .dbtn,html body .h1{height:32px;font-size:14px}' +
    'html body .dbtn:hover,html body .dbtn.on,html body .h1:hover,html body .h1.on{background:rgba(0,0,0,.08)}' +
    'html body .dlabel{font-size:13px;font-weight:520;padding:16px 10px 4px}' +
    'html body #composer{border-radius:14px;border:0;box-shadow:0 4px 20px rgba(0,0,0,.075),0 0 0 1px rgba(0,0,0,.12);max-width:768px}' +
    'html body #composer:focus-within{border:0;box-shadow:0 4px 20px rgba(0,0,0,.075),0 0 0 1px rgba(0,0,0,.22)}' +
    'html body #model{border-radius:8px;height:28px;font-weight:435}' +
    'html body .m.user .bub{background:var(--s2);color:var(--tx);border-radius:18px}' +
    'html body .m.bot .body{font-family:var(--serif);font-size:15px;line-height:21px}' +
    'html body .empty h1{font-family:var(--serif);font-size:38px;line-height:47.5px;font-weight:330}' +
    'html body .empty h1::before{content:"";display:inline-block;width:36px;height:36px;background:url(/logo.png) center/contain no-repeat;border-radius:9px;margin-right:12px;vertical-align:-6px}' +
    '}';
  var vs3 = document.createElement('style'); vs3.id = 'sx-v3'; vs3.textContent = v3; document.head.appendChild(vs3);
  var vs4 = document.createElement('style'); vs4.id = 'sx-pal'; vs4.textContent = 'html body .m.user .bub{background:#D3E597!important;color:#0B2027!important}html body.dark .m.user .bub{background:#2A5A66!important;color:#EEF3DA!important}html body.dark .sx-btn,html body.dark .sx-gate .sx-btn,html body.dark .sx-sh .sx-btn,html body.dark .sx-m.me,html body.dark .sx-dm.me,html body.dark .sx-gate .sx-chip.on,html body.dark .sx-pills button.on,html body.dark .sx-chip.on,html body.dark .sx-gate .sx-dpr:after{color:#0B2027!important}html body.dark .sx-chip.on{background:var(--ac)!important;border-color:var(--ac)!important}html body.dark .sx-send svg,html body.dark .sx-ck svg{stroke:#0B2027!important;color:#0B2027!important}html body.dark .sx-send svg *,html body.dark .sx-ck svg *{stroke:#0B2027!important}'; document.head.appendChild(vs4);

  var S = { me: null, lists: { incoming: [], outgoing: [], contacts: [] }, complete: false };
  var toast = (typeof window.toast === 'function' ? window.toast : function (t) { var e = document.getElementById('toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; document.body.appendChild(e) } e.hidden = false; e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true }, 3500) });
  function avatar(p, big) { return '<span class="sx-ring"><span class="sx-av"' + (p && p.dp ? ' style="background-image:url(' + esc(p.dp) + ')"' : '') + '>' + (p && p.dp ? '' : esc(((p && p.name) || '?').charAt(0).toUpperCase())) + '</span></span>' }

  /* ---------- forced profile ---------- */
  function initDob(ov) {
    var dd = $('#sx-dd', ov), dm = $('#sx-dm', ov), dy = $('#sx-dy', ov), hid = $('#sx-dob', ov), hh = $('#sx-dobh', ov);
    var M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], now = new Date(), Y = now.getFullYear();
    dd.innerHTML = '<option value="">Day</option>'; for (var d = 1; d <= 31; d++) dd.innerHTML += '<option value="' + d + '">' + d + '</option>';
    dm.innerHTML = '<option value="">Month</option>' + M.map(function (m, i) { return '<option value="' + (i + 1) + '">' + m + '</option>' }).join('');
    dy.innerHTML = '<option value="">Year</option>'; for (var y = Y - 5; y >= Y - 100; y--) dy.innerHTML += '<option value="' + y + '">' + y + '</option>';
    function upd() {
      hid.value = ''; var d = +dd.value, m = +dm.value, y = +dy.value; if (!d || !m || !y) { hh.textContent = 'Only you can see this'; hh.className = 'sx-hint'; return }
      var dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1 || dt.getDate() !== d) { hh.textContent = 'That date does not exist'; hh.className = 'sx-hint bad'; return }
      var age = Y - y - ((now.getMonth() < m - 1 || (now.getMonth() === m - 1 && now.getDate() < d)) ? 1 : 0); if (age < 5) { hh.textContent = 'Check the year'; hh.className = 'sx-hint bad'; return }
      hid.value = y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2); hh.textContent = M[m - 1] + ' ' + d + ', ' + y + ' (age ' + age + ')'; hh.className = 'sx-hint ok';
    }
    dd.onchange = dm.onchange = dy.onchange = upd;
  }
  var gateOpen = false;
  try { var mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.setAttribute('content', 'var(--s2)'); var vp = document.querySelector('meta[name=viewport]'); if (vp && !/viewport-fit/.test(vp.content)) vp.setAttribute('content', vp.content + ',viewport-fit=cover') } catch (e) { }
  var _rawU = window.__uname, _fn = '';
  try { Object.defineProperty(window, '__uname', { configurable: true, get: function () { return _rawU === '' ? '' : (_fn || _rawU) }, set: function (v) { _rawU = v } }) } catch (e) { }
  function fnSet() { var n = String((S.profile && S.profile.name) || '').trim().split(/\s+/)[0]; if (n && n !== _fn) { _fn = n; try { if (typeof cur !== 'undefined' && (!cur || !cur.m.length) && typeof renderAll === 'function') renderAll() } catch (e) { } } }
  function openGate(edit) {
    if (gateOpen) return; gateOpen = true; var EP = edit ? (S.profile || {}) : null;
    var ov = document.createElement('div'); ov.className = 'sx-ov'; ov.id = 'sx-gate';
    ov.innerHTML = '<div class="sx-card sx-gate"><img class="sx-logo" src="logo.png" alt="DAX"><h1>Set up your profile</h1><p class="sub sx-sub">Complete your profile to start using DAX. Your date of birth, contact number and address stay private. Only you can see them.</p>' +
      '<div class="sx-dpw"><button type="button" class="sx-dpr" id="sx-dpo" aria-label="Change profile photo"><div class="sx-dp" id="sx-dpv">Photo</div></button><button type="button" class="sx-link" id="sx-dpb">Add profile photo</button><div class="sx-hint" id="sx-dph">A profile photo is required</div><div class="sx-hint" id="sx-dpw2" style="display:none"></div><details class="sx-dpdt"><summary>Photo details</summary><div class="sx-dpd" id="sx-dpd"></div></details></div>' +
      '<div class="sx-f"><label>Full name</label><input id="sx-name" maxlength="60" autocomplete="name" placeholder="Your full name"></div>' +
      '<div class="sx-f"><label>Username</label><input id="sx-un" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="e.g. hilal_k"><div class="sx-hint" id="sx-unh">3-20 letters, numbers or _. It is unique to you. Others use it to find and @mention you.</div></div>' +
      '<div class="sx-f sx-dobf"><label>Date of birth</label><div class="sx-dob"><div class="sx-sel"><select id="sx-dd" aria-label="Day"></select></div><div class="sx-sel wide"><select id="sx-dm" aria-label="Month"></select></div><div class="sx-sel"><select id="sx-dy" aria-label="Year"></select></div></div><input id="sx-dob" type="hidden"><div class="sx-hint" id="sx-dobh">Only you can see this</div></div>' +
      '<div class="sx-f"><label>Contact number</label><input id="sx-ph" type="tel" autocomplete="tel" placeholder="+91 ..."></div>' +
      '<div class="sx-f"><label>Address</label><textarea id="sx-ad" rows="2" maxlength="200" autocomplete="street-address" placeholder="Home or office address"></textarea></div>' +
      '<div class="sx-f"><label>Bio (optional)</label><textarea id="sx-bio" rows="2" maxlength="300" placeholder="A line or two about you"></textarea><div class="sx-hint">Max 300 characters and 50 words. Shown on your profile to others.</div></div>' +
      '<div class="sx-f sx-catf"><label>Category</label><div class="sx-chips" id="sx-cat"><button type="button" class="sx-chip" data-c="personal">Personal</button><button type="button" class="sx-chip" data-c="organization">Organization</button><button type="button" class="sx-chip" data-c="student">Student</button></div></div>' +
      '<div class="sx-bar"><div class="sx-hint bad" id="sx-err"></div><button type="button" class="sx-btn" id="sx-save">Save and continue</button></div></div>';
    if (edit) {
      $('h1', ov).textContent = 'Edit profile'; $('.sx-sub', ov).textContent = 'Update your details. Your date of birth, contact number and address stay private. Only you can see them.';
      var xb = document.createElement('button'); xb.type = 'button'; xb.className = 'sx-x'; xb.id = 'sx-ecl'; xb.setAttribute('aria-label', 'Close'); xb.innerHTML = '&times;'; xb.style.cssText = 'position:absolute;right:14px;top:14px;z-index:3'; $('.sx-card', ov).style.position = 'relative'; $('.sx-card', ov).appendChild(xb);
      xb.onclick = function () { ov.remove(); gateOpen = false };
      $('#sx-dph', ov).textContent = 'Tap the photo to change it'; $('#sx-dpb', ov).textContent = 'Change photo'; $('#sx-save', ov).textContent = 'Save changes';
      $('#sx-name', ov).value = EP.name || ''; $('#sx-un', ov).value = EP.username || ''; $('#sx-ph', ov).value = EP.phone || ''; $('#sx-ad', ov).value = EP.address || ''; $('#sx-bio', ov).value = EP.bio || '';
      if (EP.dp) { var pv0 = $('#sx-dpv', ov); pv0.style.backgroundImage = 'url(' + EP.dp + ')'; pv0.textContent = '' }
    }
    document.body.appendChild(ov);
    initDob(ov);
    if (edit && EP.dob && /^\d{4}-\d{2}-\d{2}$/.test(EP.dob)) { var ps = EP.dob.split('-'); $('#sx-dy', ov).value = String(+ps[0]); $('#sx-dm', ov).value = String(+ps[1]); $('#sx-dd', ov).value = String(+ps[2]); $('#sx-dd', ov).dispatchEvent(new Event('change')) }
    var dp = '', cat = edit ? (EP.category || '') : '', unOk = !!edit, tmr = null, seq = 0;
    if (edit && cat) Array.prototype.forEach.call(ov.querySelectorAll('.sx-chip'), function (x) { x.classList.toggle('on', x.getAttribute('data-c') === cat) });
    (function () {
      var h = $('#sx-dph', ov), pv = $('#sx-dpv', ov), lb = $('#sx-dpb', ov), dgb = $('#sx-dpd', ov), dtl = $('.sx-dpdt', ov), t0 = Date.now(), lines = [];
      function say(m, c) { h.textContent = m; h.className = 'sx-hint ' + (c || '') }
      function dg(m) { lines.push(((Date.now() - t0) / 1000).toFixed(1) + 's ' + m); if (lines.length > 10) lines.shift(); dgb.textContent = lines.join('\n') }
      var INAPP = /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|Telegram|GSA\/|; wv\)|MiuiBrowser|UCBrowser|HeyTap|SamsungBrowser/i, ua = navigator.userAgent;
      dg('browser: Chrome ' + ((/Chrome\/(\d+)/.exec(ua) || [0, '?'])[1]) + (INAPP.test(ua) ? ' (in-app or alternate: ' + INAPP.exec(ua)[0] + ')' : ''));
      if (INAPP.test(ua)) { var w2 = $('#sx-dpw2', ov); w2.style.display = 'block'; w2.className = 'sx-hint bad'; w2.innerHTML = 'This looks like an in-app or alternate browser. Photo pickers can be blocked here. If it does not work, open this page in Chrome: <a href="intent://' + location.host + location.pathname + '#Intent;scheme=https;package=com.android.chrome;end" style="color:var(--ac);font-weight:700">Open in Chrome</a>' }
      function done(src) { dg('result: ok, ' + Math.round(src.length / 1024) + ' KB'); dp = src; try { localStorage.setItem('sx.dpdraft', src) } catch (e) { } pv.style.backgroundImage = 'url(' + src + ')'; pv.textContent = ''; lb.textContent = 'Change photo'; say('Photo added', 'ok') }
      function fit(el, w, hh) { if (!w || !hh) throw new Error('empty'); var s = Math.min(1, 1600 / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(hh * s); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); return c }
      function viaBitmap(f) { if (!window.createImageBitmap) return Promise.reject(new Error('nobitmap')); return createImageBitmap(f, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(f) }).then(function (b) { var o = fit(b, b.width, b.height); if (b.close) b.close(); return o }) }
      function viaImage(f) { return new Promise(function (ok, no) { var u = URL.createObjectURL(f), im = new Image(); im.onload = function () { try { ok(fit(im, im.naturalWidth || im.width, im.naturalHeight || im.height)) } catch (e) { no(e) } URL.revokeObjectURL(u) }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')) }; im.src = u }) }
      function viaReader(f) { return new Promise(function (ok, no) { var fr = new FileReader(); fr.onerror = function () { no(new Error('read')) }; fr.onload = function () { var im = new Image(); im.onload = function () { try { ok(fit(im, im.naturalWidth || im.width, im.naturalHeight || im.height)) } catch (e) { no(e) } }; im.onerror = function () { no(new Error('decode')) }; im.src = fr.result }; fr.readAsDataURL(f) }) }
      function loadSrc(f) { var why = []; function rec(n) { return function (e) { why.push(n + ':' + (e && e.message || 'err')); dg('step failed ' + n + ': ' + (e && e.message || 'err')); throw e } } return viaBitmap(f).catch(rec('bitmap')).catch(function () { return viaImage(f) }).catch(rec('image')).catch(function () { return viaReader(f) }).catch(function (e) { why.push('reader:' + (e && e.message || 'err')); var er = new Error(why.join(' | ')); throw er }) }
      /* circular crop screen */
      function openCrop(src, ok, cancel) {
        var W = window.innerWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), D = Math.max(160, Math.min(W - 24, H - 280, 440)), iw = src.width, ih = src.height, minK = D / Math.min(iw, ih), k = minK, x = 0, y = 0;
        var el = document.createElement('div'); el.className = 'sx-crop';
        el.innerHTML = '<canvas></canvas><div class="sx-ctop"><button type="button" class="sx-cx" aria-label="Cancel">&times;</button><b>Move and zoom</b><button type="button" class="sx-ck" aria-label="Use this photo"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div><div class="sx-cbot"><input type="range" min="0" max="100" value="0" aria-label="Zoom"><small>Drag to move. Pinch or use the slider to zoom.</small></div>';
        document.body.appendChild(el);
        var cv = $('canvas', el), cx = cv.getContext('2d'), sl = $('input', el); cv.width = W * dpr; cv.height = H * dpr;
        function clamp() { var mx = Math.max(0, iw * k / 2 - D / 2), my = Math.max(0, ih * k / 2 - D / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)) }
        function draw() {
          clamp(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H); cx.drawImage(src, W / 2 + x - iw * k / 2, H / 2 + y - ih * k / 2, iw * k, ih * k);
          cx.fillStyle = 'rgba(0,0,0,.66)'; cx.beginPath(); cx.rect(0, 0, W, H); cx.arc(W / 2, H / 2, D / 2, 0, Math.PI * 2, true); cx.fill('evenodd');
          cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(W / 2, H / 2, D / 2, 0, Math.PI * 2); cx.stroke();
        }
        function setK(nk) { nk = Math.max(minK, Math.min(minK * 4, nk)); var r = nk / k; x *= r; y *= r; k = nk; sl.value = Math.round((k / minK - 1) / 3 * 100); draw() }
        var ptr = {}, last = 0;
        cv.style.touchAction = 'none';
        cv.onpointerdown = function (e) { try { cv.setPointerCapture(e.pointerId) } catch (z) { } ptr[e.pointerId] = [e.clientX, e.clientY]; last = 0 };
        cv.onpointermove = function (e) {
          var p = ptr[e.pointerId]; if (!p) return; var ids = Object.keys(ptr);
          if (ids.length >= 2) { var a = ptr[ids[0]], b = ptr[ids[1]], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); ptr[e.pointerId] = [e.clientX, e.clientY]; a = ptr[ids[0]]; b = ptr[ids[1]]; var d1 = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0 > 0) setK(k * d1 / d0) }
          else { x += e.clientX - p[0]; y += e.clientY - p[1]; ptr[e.pointerId] = [e.clientX, e.clientY]; draw() }
        };
        cv.onpointerup = cv.onpointercancel = function (e) { delete ptr[e.pointerId] };
        cv.onwheel = function (e) { e.preventDefault(); setK(k * Math.exp(-e.deltaY * .0015)) };
        sl.oninput = function () { setK(minK * (1 + (+sl.value) / 100 * 3)) };
        function close() { el.remove() }
        $('.sx-cx', el).onclick = function () { close(); cancel() };
        $('.sx-ck', el).onclick = function () {
          var o = document.createElement('canvas'); o.width = o.height = 320; var c = o.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 320, 320);
          var sw = D / k; c.drawImage(src, iw / 2 - x / k - sw / 2, ih / 2 - y / k - sw / 2, sw, sw, 0, 0, 320, 320);
          var out = o.toDataURL('image/jpeg', .85); try { var px = c.getImageData(0, 0, 320, 320).data, sum = 0, nn = 0; for (var q = 0; q < px.length; q += 400) { sum += px[q] + px[q + 1] + px[q + 2]; nn += 3 } if (sum / nn < 4) { close(); cancel('This photo looks completely black. Please choose another photo.'); return } } catch (z) { } close(); if (!out || out.length < 200) { cancel('The photo came out blank. Please try again.'); return } ok(out)
        };
        draw(); window.__crop = { el: el, set: function (a, b, z) { x = a; y = b; if (z) setK(minK * z); else draw() } };
      }
      function handleFile(f) {
        if (!f) return; dg('file: ' + (f.type || 'no type') + ', ' + Math.round((f.size || 0) / 1024) + ' KB');
        function bad(m) { say(m, 'bad'); dtl.open = true }
        if (f.size < 1000) return bad('This file is empty or too small to be a photo. Please choose another photo or take a new one.');
        if (f.type && !/^image\//i.test(f.type) && !/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name || '')) return bad('Please choose an image file (JPG or PNG).');
        if (f.size > 40 * 1024 * 1024) return bad('This photo is too large. Please choose one under 40 MB.');
        say('Loading photo...', ''); lb.textContent = 'Loading...';
        loadSrc(f).then(function (src) { lb.textContent = dp ? 'Change photo' : 'Add profile photo'; say('Adjust your photo', ''); openCrop(src, done, function (m) { say(m || (dp ? 'Photo not changed' : 'A profile photo is required'), m ? 'bad' : '') }) }, function (e) {
          lb.textContent = dp ? 'Change photo' : 'Add profile photo';
          bad(/hei[cf]/i.test((f.type || '') + (f.name || '')) ? 'HEIC photos are not supported on this device. Please choose a JPG or PNG photo.' : 'This photo could not be opened. Please try another photo (JPG or PNG). Details: ' + (f.type || 'unknown type') + ', ' + Math.round((f.size || 0) / 1024) + ' KB, ' + (e && e.message || ''));
        });
      }
      /* Instagram-style glass sheet: Choose from library / Take photo */
      function openPicker() {
        if ($('.sx-psh')) return; dg('photo tapped, sheet opened');
        var sh = document.createElement('div'); sh.className = 'sx-psh';
        var ic1 = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg>', ic2 = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';
        sh.innerHTML = '<div class="sx-pbk"></div><div class="sx-pp"><i class="sx-pg"></i><b>Profile photo</b><div class="sx-prow">' + ic1 + '<span>Choose from library</span><input type="file" accept="image/*" id="sx-pf1" aria-label="Choose from library"></div><div class="sx-prow">' + ic2 + '<span>Take photo</span><input type="file" accept="image/*" capture="user" id="sx-pf2" aria-label="Take photo"></div><button type="button" class="sx-pcn">Cancel</button></div>';
        document.body.appendChild(sh); requestAnimationFrame(function () { sh.classList.add('on') });
        function close() { sh.classList.remove('on'); setTimeout(function () { sh.remove() }, 220) }
        $('.sx-pbk', sh).onclick = $('.sx-pcn', sh).onclick = close;
        ['sx-pf1', 'sx-pf2'].forEach(function (id) {
          var i = $('#' + id, sh), busy = false; ['touchstart', 'click'].forEach(function (ev) { i.addEventListener(ev, function () { dg(id === 'sx-pf1' ? 'library tapped' : 'camera tapped') }, { passive: true }) });
          function go(e) { dg('file event: ' + e.type); var f = i.files && i.files[0]; if (!f || busy) return; busy = true; close(); handleFile(f); setTimeout(function () { try { i.value = '' } catch (z) { } }, 300) }
          i.onchange = go; i.oninput = go;
        });
        window.addEventListener('focus', function onf() { window.removeEventListener('focus', onf); dg('returned to page'); setTimeout(function () { ['sx-pf1', 'sx-pf2'].forEach(function (id) { var i = $('#' + id); if (i && i.files && i.files[0]) i.dispatchEvent(new Event('change')) }) }, 800) });
      }
      pv.onclick = openPicker; lb.onclick = openPicker; pv.parentNode.onclick = openPicker;
    })();
    Array.prototype.forEach.call(ov.querySelectorAll('.sx-chip'), function (b) { b.onclick = function () { cat = b.getAttribute('data-c'); Array.prototype.forEach.call(ov.querySelectorAll('.sx-chip'), function (x) { x.classList.toggle('on', x === b) }) } });
    var un = $('#sx-un', ov), unh = $('#sx-unh', ov);
    un.oninput = function () {
      un.value = un.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); unOk = false; clearTimeout(tmr);
      if (un.value.length < 3) { unh.textContent = 'At least 3 characters'; unh.className = 'sx-hint'; return }
      unh.textContent = 'Checking...'; unh.className = 'sx-hint'; var my = ++seq;
      tmr = setTimeout(function () { api('/api/social/check?u=' + encodeURIComponent(un.value)).then(function (r) { if (my !== seq) return; if (r.j.available) { unOk = true; unh.textContent = '@' + un.value + ' is available'; unh.className = 'sx-hint ok' } else { unh.textContent = r.j.reason || r.j.error || 'Not available'; unh.className = 'sx-hint bad' } }) }, 350);
    };
    if (!edit) try { var _d = localStorage.getItem('sx.dpdraft'); if (_d && /^data:image\//.test(_d)) { dp = _d; $('#sx-dpv', ov).style.backgroundImage = 'url(' + _d + ')'; $('#sx-dpv', ov).textContent = ''; $('#sx-dpb', ov).textContent = 'Change photo'; $('#sx-dph', ov).textContent = 'Photo restored'; $('#sx-dph', ov).className = 'sx-hint ok' } } catch (e) { }
    $('#sx-save', ov).onclick = function () {
      var err = $('#sx-err', ov), b = $('#sx-save', ov); err.textContent = '';
      var body = { name: $('#sx-name', ov).value, username: un.value, dob: $('#sx-dob', ov).value, phone: $('#sx-ph', ov).value, address: $('#sx-ad', ov).value, category: cat, dp: dp, bio: $('#sx-bio', ov).value };
      if (!dp && !edit) return err.textContent = 'Add a profile photo';
      if (!body.name.trim()) return err.textContent = 'Enter your full name';
      if (!unOk) return err.textContent = 'Choose an available username';
      if (!body.dob) return err.textContent = 'Select a valid date of birth';
      if (!body.phone.trim()) return err.textContent = 'Enter your contact number';
      if (!body.address.trim()) return err.textContent = 'Enter your address';
      if (!cat) return err.textContent = 'Choose a category';
      b.disabled = true; b.textContent = 'Saving...';
      if (edit && !dp) delete body.dp;
      api('/api/social/profile', body).then(function (r) { b.disabled = false; b.textContent = edit ? 'Save changes' : 'Save and continue'; if (!r.ok) { err.textContent = (r.j.error || 'Could not save. Try again.') + (r.st ? ' (code ' + r.st + ')' : ''); return } try { localStorage.removeItem('sx.dpdraft') } catch (e) { } ov.remove(); gateOpen = false; if (edit) { try { toast('Profile updated') } catch (e) { } refresh(); setTimeout(function () { if (panel) drawPanel() }, 700); return } S.complete = true; S.profile = { username: body.username, mention: true, name: body.name, category: cat, dp: dp, bio: body.bio }; refresh() });
    };
  }

  /* ---------- state ---------- */
  var poll = null;
  function sheetOpen() { var s = $('#sheet'); return s && !s.hidden }
  function boot() {
    api('/api/auth/me').then(function (r) {
      var u = r.j && r.j.user; if (!u) { S.me = null; S.complete = false; return }
      S.me = u; if (S.complete) return;
      api('/api/social/profile').then(function (p) {
        S.complete = !!p.j.complete; S.profile = p.j.profile; try { fnSet() } catch (e) { }
        if (!S.complete) { if (!sheetOpen() && !$('.sx-ov')) openGate() } else refresh();
      });
    });
  }
  function refresh() {
    if (!S.complete) return;
    api('/api/social/lists').then(function (r) { if (!r.ok) return; S.lists = r.j; var n = (r.j.incoming || []).length, d = $('#d-people'); if (d) { var b = d.querySelector('.sx-dot'); if (n) { if (!b) { b = document.createElement('span'); b.className = 'sx-dot'; d.appendChild(b) } b.textContent = n } else if (b) b.remove() } if (panel) drawPanel() });
  }
  function addNav() {
    var nav = $('.dnav'); if (!nav || $('#d-people')) return;
    var b = document.createElement('button'); b.className = 'dbtn'; b.id = 'd-people';
    b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.7a3.5 3.5 0 010 6.6M18 14.3c2.2.6 3.7 2.5 3.7 5.7"/></svg><span>People</span>';
    b.onclick = function () { var sc = $('#scrim'); if (sc) sc.click(); if (!S.me) { var a = $('#d-acc'); if (a) a.click(); return } if (!S.complete) { boot(); return } openPanel('contacts') };
    var anchor = $('#d-conn'); nav.insertBefore(b, anchor || null);
  }

  /* ---------- People panel ---------- */
  var panel = null, tab = 'contacts', view = null;
  function openPanel(t) { tab = t || tab; view = null; if (!panel) { panel = document.createElement('div'); panel.className = 'sx-ov'; panel.id = 'sx-panel'; document.body.appendChild(panel) } drawPanel(); refresh() }
  function closePanel() { if (panel) { panel.remove(); panel = null } if (typeof barHome === 'function') barHome() }
  function stat(n, l) { return '<div><b>' + n + '</b><span>' + l + '</span></div>' }
  function rqRow(p) { return '<div class="sx-row sx-rq">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><span class="sx-h">@' + esc(p.username) + '</span><small>Wants to connect with you</small></div><div class="sx-acts"><button class="sx-btn sm" data-acc="' + esc(p.username) + '">Accept</button><button class="sx-btn sec sm" data-rem="' + esc(p.username) + '">Decline</button></div></div>' }
  var vtab = 'about';
  function avb(p) { return '<span class="sx-ring"><span class="sx-av sx-avb"' + (p && p.dp ? ' style="background-image:url(' + esc(p.dp) + ')"' : '') + '>' + (p && p.dp ? '' : esc(((p && p.name) || '?').charAt(0).toUpperCase())) + '</span></span>' }
  function igHead(p, stats) {
    return '<div class="sx-ig">' + avb(p) + '<div class="sx-igr"><div class="sx-ign">' + esc(p.name || '') + '</div><div class="sx-igu">@' + esc(p.username || '') + '</div><span class="sx-pill">' + esc(p.category || 'member') + '</span></div></div>' +
      (p.bio ? '<div class="sx-igbio">' + esc(p.bio) + '</div>' : '') +
      '<div class="sx-stats sx-igs">' + stats + '</div>';
  }
  var TI = { about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>', friends: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 010 6.4M18 14.4c2.2.7 3.5 2.6 3.5 5.6"/></svg>', req: '<svg viewBox="0 0 24 24"><path d="M3 7l9 6 9-6M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1z"/></svg>', find: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.2-4.2"/></svg>', chat: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>' };
  function tabsHtml(list, cur, attr, badge) {
    return '<div class="sx-tabs sx-igt">' + list.map(function (t) { return '<button class="sx-tab' + (cur === t[0] ? ' on' : '') + '" ' + attr + '="' + t[0] + '" aria-label="' + t[1] + '">' + TI[t[2]] + '<span>' + t[1] + '</span>' + (t[0] === 'requests' && badge ? '<i class="sx-n">' + badge + '</i>' : '') + '</button>' }).join('') + '</div>';
  }
  function drawPanel() {
    if (!panel) return; var L = S.lists, inc = L.incoming || [], con = L.contacts || [], out = L.outgoing || [], P = S.profile || {};
    var h = '<div class="sx-card">';
    if (view) {
      var msgs = lsGet(view.username), kv = function (l, v) { return '<div class="sx-kv"><span>' + l + '</span><span>' + (v ? esc(v) : 'Not shared') + '</span></div>' };
      h += '<div class="sx-top"><button class="sx-x" id="sx-back" aria-label="Back">&larr;</button><b>@' + esc(view.username) + '</b><button class="sx-x" id="sx-close" aria-label="Close">&times;</button></div>' +
        igHead(view, stat(msgs.length, 'AI messages') + stat('Friends', 'Status')) +
        '<div class="sx-btns"><button class="sx-btn" id="sx-msg">Message</button><button class="sx-btn sec" id="sx-chat">Ask AI</button><button class="sx-btn sec" id="sx-rm">Remove</button></div>' +
        tabsHtml([['about', 'About', 'about'], ['chat', 'AI chat', 'chat']], vtab, 'data-vt');
      if (vtab === 'about') h += '<div class="sx-sec">Public details</div>' + kv('Name', view.name) + kv('Username', '@' + view.username) + kv('Category', view.category) + kv('Email', view.email) + '<div class="sx-note2">Birthday, phone and address are private and never shown to others.</div>';
      else h += '<div class="sx-sec">Recent messages</div>' + (msgs.length ? msgs.slice(-5).map(bub).join('').replace(/class="sx-m /g, 'class="sx-m sx-mp ') : '<div class="sx-empty"><i>&#128172;</i>No messages yet.</div>') + '<div class="sx-pad" style="margin-top:12px"><button class="sx-btn" id="sx-msg2">Open chat</button></div>';
      panel.innerHTML = h + '</div>'; bindPanel(); bindIg(); return;
    }
    var ab = function (l, v) { return '<div class="sx-kv"><span>' + l + '</span><span>' + (v ? esc(v) : 'Not added') + '</span></div>' };
    h += '<div class="sx-top"><b style="text-align:left;padding-left:8px"><button id="sx-sw" class="sx-swb" aria-label="Switch account">' + esc(P.username || 'profile') + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></b><button class="sx-x sx-hb" id="sx-menu" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><button class="sx-x" id="sx-close" aria-label="Close">&times;</button></div>' +
      igHead(P, stat(con.length, 'Friends') + stat(inc.length, 'Requests') + stat(out.length, 'Pending')) +
      '<div class="sx-btns"><button class="sx-btn sec" id="sx-editp">Edit profile</button><button class="sx-btn sec" id="sx-share">Share profile</button><button class="sx-btn sec" id="sx-addf">Add friends</button></div>' +
      tabsHtml([['about', 'About', 'about'], ['contacts', 'Friends', 'friends'], ['requests', 'Requests', 'req'], ['find', 'Find', 'find']], tab, 'data-t', inc.length) + '<div class="sx-list">';
    if (tab === 'about') h += '<div class="sx-sec">Private details &middot; only you can see these</div>' + ab('Email', P.email || (S.me && S.me.email)) + ab('Contact number', P.phone) + ab('Address', P.address) + ab('Birthday', P.dob) +
      '<div class="sx-sec">Privacy</div><div class="sx-sw"><span>Let people find me and @mention me by <b>@' + esc(P.username || '') + '</b></span><input type="checkbox" id="sx-mt"' + (P.mention === false ? '' : ' checked') + '></div><div class="sx-note2">Friends only see your name, photo, category and email. Birthday, phone and address stay private.</div>';
    if (tab === 'contacts') h += con.length ? con.map(function (p) { return '<div class="sx-row" data-open="' + esc(p.username) + '" style="cursor:pointer">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + ' &middot; <span style="text-transform:capitalize">' + esc(p.category || '') + '</span></small></div><div class="sx-acts"><button class="sx-btn sec sm" data-ask="' + esc(p.username) + '">Ask AI</button></div></div>' }).join('') : '<div class="sx-empty"><i>&#128100;</i>No contacts yet.<br>Go to Find, search a username and send a request.</div>';
    if (tab === 'requests') {
      h += inc.length ? '<div class="sx-sec">Requests &middot; ' + inc.length + '</div>' + inc.map(rqRow).join('') : '<div class="sx-empty"><i>&#128236;</i>No new requests.</div>';
      if (out.length) h += '<div class="sx-sec">Sent requests</div>' + out.map(function (p) { return '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + ' &middot; pending</small></div><div class="sx-acts"><button class="sx-btn sec sm" data-rem="' + esc(p.username) + '">Cancel</button></div></div>' }).join('');
    }
    if (tab === 'find') h += '<div class="sx-srch"><input id="sx-q" placeholder="Search by exact @username" autocapitalize="none" autocorrect="off" spellcheck="false"></div><div id="sx-res"></div>';
    panel.innerHTML = h + '</div></div>'; bindPanel(); bindIg();
  }
  function menuClose() { var m = document.getElementById('sx-mn'); if (m) m.remove() }
  function openMenu() {
    menuClose(); var P = S.profile || {};
    var I = function (d) { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>' };
    var items = [
      ['General', 'General', I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')],
      ['Connections', 'Plugins', I('<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>')],
      ['Appearance', 'Appearance', I('<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="var(--tx)"/>')],
      ['Personalization', 'Personalization', I('<path d="M12 3l2.4 5.6 6.1.5-4.6 4 1.4 6-5.3-3.2L6.7 19l1.4-6-4.6-4 6.1-.5z"/>')],
      ['Data controls', 'Data controls', I('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>')],
      ['Archived chats', 'Archived chats', I('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>')],
      ['Personalization', 'Memory', I('<path d="M9 3a4 4 0 0 0-4 4 4 4 0 0 0-2 4 4 4 0 0 0 2 3.5A4 4 0 0 0 9 19a3 3 0 0 0 3 2V3a3 3 0 0 0-3 0zM15 3a4 4 0 0 1 4 4 4 4 0 0 1 2 4 4 4 0 0 1-2 3.5A4 4 0 0 1 15 19a3 3 0 0 1-3 2"/>')]
    ];
    var m = document.createElement('div'); m.id = 'sx-mn'; m.className = 'sx-fp';
    m.innerHTML = '<div class="sx-fph"><button class="sx-fb" id="sx-fb" aria-label="Back"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><b>Settings and activity</b><span class="sx-fb"></span></div><div class="sx-fl">' +
      items.map(function (it, i) { return '<button class="sx-mi" data-i="' + i + '">' + it[2] + '<span>' + it[1] + '</span></button>' }).join('') +
      '<div class="sx-fsep"></div><button class="sx-mi sx-red" data-lo="1"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e0245e" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg><span>Log out</span></button></div>';
    document.body.appendChild(m);
    m.querySelector('#sx-fb').onclick = menuClose;
    Array.prototype.forEach.call(m.querySelectorAll('.sx-mi'), function (b) {
      b.onclick = function () {
        if (b.getAttribute('data-lo')) { logoutSheet(); return }
        var it = items[+b.getAttribute('data-i')]; menuClose(); ovClose(); setTab('home');
        if (window.openSettings) window.openSettings(it[0]);
      };
    });
  }
  function logoutSheet(sw) {
    menuClose(); var P = S.profile || {}, nm = P.username || (S.me && S.me.name) || 'your account';
    var m = document.createElement('div'); m.id = 'sx-mn';
    m.innerHTML = '<div class="sx-mscr"></div><div class="sx-msh"><span class="sx-pg"></span><div class="sx-lt">' + (sw ? 'Switch account' : 'Log out from @' + esc(nm) + '?') + '</div><div class="sx-ls">' + (sw ? 'DAX keeps one account signed in on this device. Log out to sign in with another account. Your chats and memory stay saved.' : 'Your chats and memory stay saved on your account.') + '</div><button class="sx-lb sx-lbr" id="sx-lo">Log out</button><button class="sx-lb" id="sx-lc">Cancel</button></div>';
    document.body.appendChild(m);
    m.querySelector('.sx-mscr').onclick = menuClose; m.querySelector('#sx-lc').onclick = menuClose;
    m.querySelector('#sx-lo').onclick = function () { var b = this; b.disabled = true; b.textContent = 'Logging out...'; sxAccDel(nm); fetch('/api/auth/logout', { method: 'POST' }).then(function () { location.reload() }).catch(function () { b.disabled = false; b.textContent = 'Log out'; try { toast('Could not log out. Check your connection.') } catch (e) { } }) };
  }

  function switchSheet() {
    menuClose(); var cur = (S.profile && S.profile.username) || (S.me && S.me.name) || '';
    var accs = sxAccs(); if (cur && !accs.some(function (a) { return a.u === cur })) accs = [{ u: cur, tok: '', cur: 1 }].concat(accs);
    var m = document.createElement('div'); m.id = 'sx-mn';
    m.innerHTML = '<div class="sx-mscr"></div><div class="sx-msh"><span class="sx-pg"></span><div class="sx-lt">Switch account</div>' +
      accs.map(function (a) { return '<button class="sx-acc" data-u="' + esc(a.u) + '"' + (a.u === cur ? ' data-cur="1"' : '') + '><span class="sx-ava">' + esc(a.u.slice(0, 1).toUpperCase()) + '</span><span>@' + esc(a.u) + (a.u === cur ? '<small>Current account</small>' : (a.tok ? '' : '<small>Log in once more to enable switching</small>')) + '</span>' + (a.u === cur ? '<span class="sx-tick">&#10003;</span>' : '') + '</button>' }).join('') +
      '<div id="sx-addbox"><button class="sx-lb" id="sx-aa">Add account</button></div>' +
      '<button class="sx-lb" id="sx-lc">Cancel</button></div>';
    document.body.appendChild(m);
    m.querySelector('.sx-mscr').onclick = menuClose; m.querySelector('#sx-lc').onclick = menuClose;
    Array.prototype.forEach.call(m.querySelectorAll('.sx-acc'), function (b) {
      b.onclick = function () {
        var u2 = b.getAttribute('data-u'); if (u2 === cur) return;
        var a = sxAccs().filter(function (x) { return x.u === u2 })[0];
        if (!a || !a.tok) { try { toast('Log in to @' + u2 + ' once more to enable switching') } catch (e) { } return }
        b.disabled = true;
        api('/api/social/switch', { token: a.tok }).then(function (r) {
          if (r.ok) { location.reload(); return }
          b.disabled = false; if (r.st === 401) sxAccDel(u2);
          try { toast(r.j.error || 'Could not switch') } catch (e) { }
        });
      };
    });
    m.querySelector('#sx-aa').onclick = function () {
      var bx = m.querySelector('#sx-addbox');
      bx.innerHTML = '<input class="sx-ain" id="sx-au" placeholder="Username" autocomplete="username"><input class="sx-ain" id="sx-ap" type="password" placeholder="Password" autocomplete="current-password"><button class="sx-lb sx-lbr" id="sx-al" style="background:var(--ac);color:#fff">Log in</button>';
      bx.querySelector('#sx-al').onclick = function () {
        var un2 = bx.querySelector('#sx-au').value.trim().toLowerCase(), pw = bx.querySelector('#sx-ap').value; if (!un2 || !pw) return;
        this.disabled = true; var btn = this;
        fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: un2, password: pw }) }).then(function (r) { return r.json().catch(function () { return {} }).then(function (jj) { return { ok: r.ok, j: jj } }) }).then(function (r) {
          if (r.ok && r.j.token) { sxAccAdd(un2, r.j.token); location.reload(); return }
          btn.disabled = false; try { toast(r.j.error || 'Wrong username or password') } catch (e) { }
        });
      };
    };
  }
  // ---- Share profile QR screen ----
  var QRGR = [
    { s: ['#AACC00', '#80B918'], c: '#0B2027' },
    { s: ['#80B918', '#0B2027'], c: '#0B2027' },
    { s: ['#0B2027', '#113039'], c: '#0B2027' },
    { s: ['#EEF800', '#AACC00'], c: '#0B2027' }
  ];
  function qrRRect(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath() }
  function qrSheet() {
    var u = (S.profile && S.profile.username) || (S.me && S.me.name) || ''; if (!u) return;
    var link = location.origin + '/#add=' + u, gi = 0, qm = qrcode(0, 'H'); qm.addData(link); qm.make();
    var d = document.createElement('div'); d.id = 'sx-qr';
    d.innerHTML = '<div class="sx-qbg" id="sx-qbg"></div><button class="sx-qx" id="sx-qx" aria-label="Close">&times;</button><div class="sx-qpill" id="sx-qpill">COLOR</div>' +
      '<div class="sx-qcard"><canvas id="sx-qc" width="720" height="720"></canvas><div class="sx-quser" id="sx-qu">@' + esc(u) + '</div></div>' +
      '<div class="sx-qacts">' +
      '<button class="sx-qb" id="sx-qsh"><i><svg viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.6l6.8-4.2M8.6 13.4l6.8 4.2"/></svg></i><span>Share profile</span></button>' +
      '<button class="sx-qb" id="sx-qcp"><i><svg viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7"/></svg></i><span>Copy link</span></button>' +
      '<button class="sx-qb" id="sx-qdl"><i><svg viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M6.5 10.5L12 16l5.5-5.5M5 20h14"/></svg></i><span>Download</span></button></div>';
    document.body.appendChild(d);
    var bg = d.querySelector('#sx-qbg'), cv = d.querySelector('#sx-qc'), qu = d.querySelector('#sx-qu'), logo = new Image(), logoOk = false;
    logo.onload = function () { logoOk = true; paint() }; logo.src = '/logo.png';
    function paint() {
      var th = QRGR[gi]; bg.style.background = 'linear-gradient(165deg,' + th.s[0] + ' 0%,' + th.s[1] + ' 100%)'; qu.style.color = th.c;
      var n = qm.getModuleCount(), cell = Math.max(8, Math.floor(720 / (n + 8))), W = (n + 8) * cell, off = cell * 4;
      if (cv.width !== W) { cv.width = W; cv.height = W }
      var x = cv.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, W);
      function finder(cx, cy) { x.fillStyle = th.c; qrRRect(x, off + cx * cell, off + cy * cell, cell * 7, cell * 7, cell * .8); x.fill(); x.fillStyle = '#fff'; qrRRect(x, off + (cx + 1) * cell, off + (cy + 1) * cell, cell * 5, cell * 5, cell * .56); x.fill(); x.fillStyle = th.c; qrRRect(x, off + (cx + 2) * cell, off + (cy + 2) * cell, cell * 3, cell * 3, cell * .36); x.fill() }
      x.fillStyle = th.c;
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) { if (!qm.isDark(r, c)) continue; if ((r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)) continue; x.beginPath(); x.arc(off + (c + .5) * cell, off + (r + .5) * cell, cell * .56, 0, 7); x.fill() }
      finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
      if (logoOk) { var ls = Math.round(W * .2), lx = (W - ls) / 2; x.fillStyle = '#fff'; qrRRect(x, lx - W * .015, lx - W * .015, ls + W * .03, ls + W * .03, W * .05); x.fill(); x.drawImage(logo, lx, lx, ls, ls) }
    }
    function cycle() { gi = (gi + 1) % QRGR.length; paint() }
    bg.onclick = cycle; d.querySelector('#sx-qpill').onclick = cycle;
    d.querySelector('#sx-qx').onclick = function () { d.remove() };
    function copy() { var done = function () { try { toast('Link copied') } catch (e) { } }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { try { toast('Could not copy') } catch (e) { } }); else { var ta = document.createElement('textarea'); ta.value = link; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done() } catch (x) { } ta.remove() } }
    d.querySelector('#sx-qsh').onclick = function () { if (navigator.share) { navigator.share({ title: 'DAX', text: 'Find me on DAX: @' + u, url: link }).catch(function () { }) } else copy() };
    d.querySelector('#sx-qcp').onclick = copy;
    d.querySelector('#sx-qdl').onclick = function () {
      var th = QRGR[gi], W = 1080, H = 1440, c2 = document.createElement('canvas'); c2.width = W; c2.height = H; var x = c2.getContext('2d');
      var g = x.createLinearGradient(0, 0, W * .25, H); g.addColorStop(0, th.s[0]); g.addColorStop(1, th.s[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
      var cw = 880, chh = 1030, cx = (W - cw) / 2, cy = 190; x.fillStyle = '#fff'; qrRRect(x, cx, cy, cw, chh, 54); x.fill();
      x.drawImage(cv, cx + 80, cy + 70, cw - 160, cw - 160);
      x.fillStyle = th.c; x.font = '700 62px -apple-system,Segoe UI,Roboto,sans-serif'; x.textAlign = 'center'; x.fillText('@' + u, W / 2, cy + chh - 90);
      var a = document.createElement('a'); a.download = 'dax-' + u + '-qr.png'; a.href = c2.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
      try { toast('QR image saved') } catch (e) { }
    };
    paint();
  }
  function bindIg() {
    var P = S.profile || {};
    Array.prototype.forEach.call(panel.querySelectorAll('[data-vt]'), function (b) { b.onclick = function () { vtab = b.getAttribute('data-vt'); drawPanel() } });
    function toMsg() { var v = view; if (!v) return; ovClose(); setTab('chat'); drawThread(v) }
    var m1 = $('#sx-msg', panel); if (m1) m1.onclick = toMsg; var m2 = $('#sx-msg2', panel); if (m2) m2.onclick = toMsg;
    var sh = $('#sx-share', panel); if (sh) sh.onclick = qrSheet;
    var mn = $('#sx-menu', panel); if (mn) mn.onclick = openMenu; var swb = $('#sx-sw', panel); if (swb) swb.onclick = switchSheet;
    var ep = $('#sx-editp', panel); if (ep) ep.onclick = function () { openGate(true) };
    var cu = $('#sx-copyu', panel); if (cu) cu.onclick = function () { var b = cu; if (navigator.clipboard) navigator.clipboard.writeText('@' + (P.username || '')).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy username' }, 1600) }) };
    var af = $('#sx-addf', panel); if (af) af.onclick = function () { tab = 'find'; drawPanel() };
  }
  function bindPanel() {
    var c = $('#sx-close', panel); if (c) c.onclick = closePanel;
    var bk = $('#sx-back', panel); if (bk) bk.onclick = function () { view = null; vtab = 'about'; drawPanel() };
    var ch = $('#sx-chat', panel); if (ch) ch.onclick = function () { var u = view.username; closePanel(); var i = $('#in'); if (i) { i.value = '@' + u + ' '; i.focus(); i.dispatchEvent(new Event('input')) } };
    var rm = $('#sx-rm', panel); if (rm) rm.onclick = function () { if (!confirm('Remove @' + view.username + ' from your contacts?')) return; api('/api/social/remove', { username: view.username }).then(function () { view = null; tab = 'contacts'; refresh(); drawPanel() }) };
    Array.prototype.forEach.call(panel.querySelectorAll('[data-ask]'), function (b) { b.onclick = function (e) { e.stopPropagation(); var u = b.getAttribute('data-ask'); closePanel(); var i = $('#in'); if (i) { i.value = '@' + u + ' '; i.focus(); i.dispatchEvent(new Event('input')) } } });
    var mt = $('#sx-mt', panel); if (mt) mt.onchange = function () { api('/api/social/mention', { on: mt.checked }).then(function (r) { if (r.ok && S.profile) S.profile.mention = r.j.mention }) };
    Array.prototype.forEach.call(panel.querySelectorAll('.sx-tab'), function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); drawPanel() } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-open]'), function (r) { r.onclick = function () { var u = r.getAttribute('data-open'); var p = (S.lists.contacts || []).filter(function (x) { return x.username === u })[0]; if (p) { view = p; drawPanel() } } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-acc]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/accept', { username: b.getAttribute('data-acc') }).then(function () { refresh() }) } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-rem]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/remove', { username: b.getAttribute('data-rem') }).then(function () { refresh() }) } });
    var q = $('#sx-q', panel); if (q) { var t = null; q.oninput = function () { clearTimeout(t); t = setTimeout(function () { doFind(q.value) }, 350) }; q.focus() }
  }
  function doFind(v) {
    var box = $('#sx-res', panel); if (!box) return; v = String(v || '').trim().replace(/^@/, '').toLowerCase();
    if (v.length < 3) { box.innerHTML = '<div class="sx-empty">Enter the full username (at least 3 characters).</div>'; return }
    api('/api/social/find?q=' + encodeURIComponent(v)).then(function (r) {
      if (!$('#sx-res', panel)) return; var p = r.j.results && r.j.results[0];
      if (!p) { box.innerHTML = '<div class="sx-empty">No user found with this username.</div>'; return }
      var act = p.state === 'contact' ? '<small>Contact</small>' : p.state === 'sent' ? '<small>Requested</small>' : p.state === 'incoming' ? '<button class="sx-btn sm" data-fa="1">Accept</button>' : '<button class="sx-btn sm" data-fr="1">Send request</button>';
      box.innerHTML = '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div><div class="sx-acts">' + act + '</div></div>';
      var b = box.querySelector('[data-fr]'); if (b) b.onclick = function () { b.disabled = true; api('/api/social/request', { username: p.username }).then(function (x) { b.outerHTML = '<small>' + (x.ok ? (x.j.state === 'contact' ? 'Connected' : 'Request sent') : esc(x.j.error || 'Failed')) + '</small>'; refresh() }) };
      var a = box.querySelector('[data-fa]'); if (a) a.onclick = function () { a.disabled = true; api('/api/social/accept', { username: p.username }).then(function () { a.outerHTML = '<small>Connected</small>'; refresh() }) };
    });
  }

  /* ---------- @mention ---------- */
  var pop = null, popIdx = 0, popList = [];
  function hidePop() { if (pop) { pop.remove(); pop = null } }
  function onInput() {
    var i = $('#in'); if (!i || !S.complete) return hidePop();
    var before = i.value.slice(0, i.selectionStart || 0), m = /(?:^|\s)@([a-z0-9_]*)$/i.exec(before); if (!m) return hidePop();
    var q = m[1].toLowerCase(); popList = (S.lists.contacts || []).filter(function (p) { return p.username.indexOf(q) === 0 || p.name.toLowerCase().indexOf(q) === 0 }).slice(0, 5);
    if (!popList.length) return hidePop(); popIdx = 0;
    if (!pop) { pop = document.createElement('div'); pop.id = 'sx-pop'; document.body.appendChild(pop) }
    var r = i.getBoundingClientRect(); pop.style.bottom = (window.innerHeight - r.top + 8) + 'px'; pop.style.left = Math.max(12, r.left) + 'px'; pop.style.right = 'auto'; pop.style.width = Math.min(380, window.innerWidth - 24) + 'px';
    pop.innerHTML = popList.map(function (p, k) { return '<button type="button" class="sx-pi' + (k === 0 ? ' on' : '') + '" data-k="' + k + '">' + avatar(p) + '<span class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></span></button>' }).join('');
    Array.prototype.forEach.call(pop.querySelectorAll('.sx-pi'), function (b) { b.onmousedown = b.ontouchstart = function (e) { e.preventDefault(); pick(+b.getAttribute('data-k')) } });
  }
  function pick(k) {
    var p = popList[k], i = $('#in'); if (!p || !i) return; var pos = i.selectionStart || 0, before = i.value.slice(0, pos), after = i.value.slice(pos);
    before = before.replace(/@[a-z0-9_]*$/i, '@' + p.username + ' '); i.value = before + after; i.setSelectionRange(before.length, before.length); hidePop(); i.focus(); i.dispatchEvent(new Event('input'));
  }
  function mentionOf(txt) {
    if (!S.complete) return null; var re = /(^|\s)@([a-z0-9_]{3,20})(?![a-z0-9_])/gi, m;
    while ((m = re.exec(txt || ''))) { var h = m[2].toLowerCase(); var ok = (S.lists.contacts || []).filter(function (p) { return p.username === h })[0]; if (ok) { var t = ((txt || '').slice(0, m.index) + ' ' + (txt || '').slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); return { to: ok, text: t || ('@' + h) } } }
    return null;
  }
  function addBubble(cls, html) { var box = $('#msgs'); if (!box) return null; document.body.classList.remove('home'); var d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; box.appendChild(d); var ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight; return d }
  function sendMention(mn) {
    var i = $('#in'); var orig = i.value.trim(); i.value = ''; i.style.height = 'auto'; hidePop();
    addBubble('user', '<div class="bub">' + esc(orig) + '</div>');
    var bot = addBubble('bot', '<div class="body"><span class="sx-tag">@' + esc(mn.to.username) + "'s AI</span><div class=\"sx-bd\">...</div></div>");
    api('/api/social/ask', { username: mn.to.username, message: mn.text }).then(function (r) {
      var el = bot && bot.querySelector('.sx-bd'); if (!el) return;
      el.textContent = r.ok ? (r.j.reply || '(no reply)') : (r.j.error || 'Failed');
      var ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    });
  }
  function hook() {
    var i = $('#in'), s = $('#send'); if (!i || !s || i.__sx) return; i.__sx = 1;
    i.addEventListener('input', onInput); i.addEventListener('blur', function () { setTimeout(hidePop, 150) });
    i.addEventListener('keydown', function (e) {
      if (pop) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); popIdx = (popIdx + (e.key === 'ArrowDown' ? 1 : popList.length - 1)) % popList.length; Array.prototype.forEach.call(pop.querySelectorAll('.sx-pi'), function (b, k) { b.classList.toggle('on', k === popIdx) }); return } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(popIdx); return } if (e.key === 'Escape') { hidePop(); return } }
      if (e.key === 'Enter' && !e.shiftKey && !/Android|iPhone/i.test(navigator.userAgent)) { var mn = mentionOf(i.value); if (mn) { e.preventDefault(); e.stopImmediatePropagation(); sendMention(mn) } }
    }, true);
    s.addEventListener('click', function (e) { var mn = mentionOf(i.value); if (mn) { e.preventDefault(); e.stopImmediatePropagation(); sendMention(mn) } }, true);
  }


  try { // QR profile link: open the app on that person's find card
    var madd = /^#add=([a-z0-9_.-]{3,24})$/i.exec(location.hash || '');
    if (madd) { var addu = madd[1].toLowerCase(); history.replaceState(null, '', location.pathname); var tw = setInterval(function () { if (!S.complete) return; clearInterval(tw); setTab('search'); drawSearch(); var inp = document.getElementById('sx-sq'); if (inp) { inp.value = addu; inp.dispatchEvent(new Event('input')) } }, 700); setTimeout(function () { clearInterval(tw) }, 15000) }
  } catch (e) { }
  function start() { addNav(); hook(); boot(); setInterval(function () { addNav(); hook(); if (!S.complete) boot(); else refresh() }, 45000); setInterval(function () { if (!S.complete) boot() }, 6000) }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 400) }); else setTimeout(start, 400);

  /* ===== floating bottom bar (mobile) ===== */
  var bar = null, barOn = 'home', fview = null;
  var IC = {
    home: '<svg viewBox="0 0 24 24"><path d="M4 10.6L12 3.9l8 6.7v8.6a1.3 1.3 0 01-1.3 1.3H15v-5.9a1 1 0 00-1-1h-4a1 1 0 00-1 1v5.9H5.3A1.3 1.3 0 014 19.2z"/></svg>',
    hist: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M10 8.3v7.4l6-3.7z"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 3.4L9.7 13.3M21 3.4l-6.8 17-4.5-7.1L2.5 9.2z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7.2"/><path d="M16.2 16.2L21 21"/></svg>'
  };
  var TABS = [['home', 'Home'], ['hist', 'Chat history'], ['chat', 'Friends'], ['search', 'Search friends'], ['me', 'Your profile']];
  function lsKey(u) { return 'sx.fc.' + ((S.profile && S.profile.username) || (S.me && S.me.username) || 'me') + '.' + u }
  function lsGet(u) { try { return JSON.parse(localStorage.getItem(lsKey(u)) || '[]') } catch (e) { return [] } }
  function lsSet(u, a) { try { localStorage.setItem(lsKey(u), JSON.stringify(a.slice(-60))) } catch (e) { } }
  function ovClose() { ['sx-v-hist', 'sx-v-friends', 'sx-v-search'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove() }); fview = null; if (panel) { panel.remove(); panel = null } }
  function setTab(n) {
    barOn = n; if (!bar) return; var idx = 0;
    Array.prototype.forEach.call(bar.querySelectorAll('.sx-bt'), function (b, i) { var on = b.getAttribute('data-n') === n; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); if (on) idx = i });
    var ind = $('.sx-bi', bar); if (ind) { if (ind._i !== undefined && ind._i !== idx) { ind.classList.add('mv'); clearTimeout(ind._t); ind._t = setTimeout(function () { ind.classList.remove('mv') }, 160) } ind._i = idx; ind.style.transform = 'translateX(' + (idx * 100) + '%)' }
  }
  function barHome() { setTab('home') }
  function needAcct() { if (!S.me) { var a = $('#d-acc'); if (a) a.click(); return true } if (!S.complete) { boot(); return true } return false }
  function ovMake(id, inner) {
    ovClose(); var o = document.createElement('div'); o.className = 'sx-ov sx-vo'; o.id = id; o.innerHTML = '<div class="sx-card">' + inner + '</div>'; document.body.appendChild(o); return o;
  }
  function go(n) {
    if (n === 'home') { ovClose(); setTab('home'); return }
    if ((n === 'chat' || n === 'search' || n === 'me') && needAcct()) return;
    setTab(n);
    if (n === 'hist') drawHist(); else if (n === 'chat') drawFriends(); else if (n === 'search') drawSearch(); else { ovClose(); tab = 'about'; openPanel('about') }
  }
  function topBar(t, right) { return '<div class="sx-top"><span style="width:38px"></span><b>' + t + '</b>' + (right || '<span style="width:38px"></span>') + '</div>' }
  var IBX = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.2-4.2"/></svg>';
  function ago(ts) { if (!ts) return ''; var s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd' }
  S.dmu = {}; function unGet(u) { if (S.dmu && S.dmu[u] > 0) return true; try { return localStorage.getItem(lsKey(u) + '.un') === '1' } catch (e) { return false } }
  function unSet(u, v) { try { if (v) localStorage.setItem(lsKey(u) + '.un', '1'); else localStorage.removeItem(lsKey(u) + '.un') } catch (e) { } }
  function inboxHead(title, rightIcon, rid) { return '<div class="sx-inh"><b>' + title + '</b><button type="button" class="sx-inb" id="' + rid + '" aria-label="' + (rid === 'sx-hnew' ? 'New chat' : 'Find friends') + '">' + rightIcon + '</button></div>' }
  function drawHist() {
    var items = Array.prototype.slice.call(document.querySelectorAll('#hist .h1')), data = null, fl = 'all';
    try { if (typeof chats !== 'undefined' && Array.isArray(chats)) data = chats } catch (e) { }
    var o = ovMake('sx-v-hist', inboxHead('Chats', '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>', 'sx-hnew') +
      '<div class="sx-isr">' + IBX + '<input id="sx-hq" placeholder="Search or ask DAX" autocomplete="off"></div>' +
      '<div class="sx-pills" id="sx-hp"><button type="button" class="on" data-f="all">All</button><button type="button" data-f="pin">Pinned</button></div><div class="sx-list" id="sx-hl"></div>');
    function paint() {
      var q = ($('#sx-hq', o).value || '').toLowerCase(), box = $('#sx-hl', o), h = '', n = 0;
      items.forEach(function (el, i) {
        var s = el.querySelector('span'), raw = s ? s.textContent : el.textContent, pin = raw.indexOf('\ud83d\udccc') >= 0, ttl = raw.replace('\ud83d\udccc', '').trim();
        if (fl === 'pin' && !pin) return; var c = null, pv = ''; if (data) { var id = el.getAttribute('data-id'); for (var k = 0; k < data.length; k++) if (data[k].id === id) c = data[k] }
        if (c && c.m && c.m.length) { var m = c.m[c.m.length - 1], tx = String((m && m.content) || (m && m.task) || '').replace(/\s+/g, ' ').trim(); pv = (m && m.role === 'user' ? 'You: ' : '') + tx.slice(0, 70) }
        if (q && (ttl + ' ' + pv).toLowerCase().indexOf(q) < 0) return; n++; var cur = el.classList.contains('on');
        h += '<div class="sx-row sx-ir' + (cur ? ' cur' : '') + '" data-i="' + i + '"><span class="sx-ring"><span class="sx-av sx-avb sx-ia"><img src="logo.png" alt=""></span></span><div class="sx-who"><b>' + esc(ttl) + '</b><small>' + (cur ? 'Current chat' + (pv ? ' &middot; ' : '') : '') + esc(pv || (cur ? '' : 'No messages yet')) + '</small></div>' + (pin ? '<span class="sx-pn">&#128204;</span>' : '') + '</div>';
      });
      box.innerHTML = n ? h : '<div class="sx-empty"><i>&#128172;</i>' + (items.length ? 'No chats match.' : 'No chats yet. Tap the pencil to start one.') + '</div>';
      Array.prototype.forEach.call(box.querySelectorAll('[data-i]'), function (r) { r.onclick = function () { var el = items[+r.getAttribute('data-i')]; ovClose(); setTab('home'); if (el) el.click() } });
    }
    paint(); $('#sx-hq', o).oninput = paint;
    Array.prototype.forEach.call(o.querySelectorAll('#sx-hp button'), function (b) { b.onclick = function () { fl = b.getAttribute('data-f'); Array.prototype.forEach.call(o.querySelectorAll('#sx-hp button'), function (x) { x.classList.toggle('on', x === b) }); paint() } });
    $('#sx-hnew', o).onclick = function () { ovClose(); setTab('home'); var b = $('#new'); if (b) b.click() };
  }
  var ffl = 'chats';
  function drawFriends() {
    var L = S.lists || {}, con = L.contacts || [], inc = L.incoming || [];
    var o = ovMake('sx-v-friends', inboxHead('Friends', IBX, 'sx-fsr') + '<div class="sx-isr">' + IBX + '<input id="sx-fq" placeholder="Search friends" autocomplete="off"></div>' +
      '<div class="sx-pills" id="sx-fp"><button type="button" data-f="chats">Chats</button><button type="button" data-f="req">Requests' + (inc.length ? ' <i>' + inc.length + '</i>' : '') + '</button></div><div class="sx-list" id="sx-fl"></div>');
    function paint() {
      var q = ($('#sx-fq', o).value || '').toLowerCase(), box = $('#sx-fl', o), h = '';
      Array.prototype.forEach.call(o.querySelectorAll('#sx-fp button'), function (x) { x.classList.toggle('on', x.getAttribute('data-f') === ffl) });
      if (ffl === 'req') {
        h = inc.length ? inc.map(rqRow).join('') : '<div class="sx-empty"><i>&#128236;</i>No new requests.</div>';
      } else {
        var rows = con.filter(function (p) { return !q || (p.name + ' ' + p.username).toLowerCase().indexOf(q) >= 0 }).map(function (p) { var m = lsGet(p.username), last = m[m.length - 1]; return { p: p, last: last, ts: last && last.ts || 0, un: unGet(p.username) } });
        rows.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0) });
        h = rows.length ? rows.map(function (r) { var p = r.p, last = r.last; return '<div class="sx-row sx-ir' + (r.un ? ' unr' : '') + '" data-f="' + esc(p.username) + '">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>' + (last ? esc((last.r === 'u' ? 'You: ' : '') + last.t.slice(0, 60)) + (last.ts ? ' &middot; ' + ago(last.ts) : '') : 'Say hi to @' + esc(p.username) + "'s AI") + '</small></div>' + (r.un ? '<span class="sx-udot"></span>' : '') + '</div>' }).join('') :
          '<div class="sx-empty"><i>&#128101;</i>' + (con.length ? 'No friends match.' : 'No friends yet.<br>Tap the search icon to find people by username.') + '</div>';
      }
      box.innerHTML = h;
      Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (r) { r.onclick = function () { var u = r.getAttribute('data-f'); var p = con.filter(function (x) { return x.username === u })[0]; if (p) drawThread(p) } });
      Array.prototype.forEach.call(box.querySelectorAll('[data-acc]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/accept', { username: b.getAttribute('data-acc') }).then(function () { refresh(); setTimeout(drawFriends, 400) }) } });
      Array.prototype.forEach.call(box.querySelectorAll('[data-rem]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/remove', { username: b.getAttribute('data-rem') }).then(function () { refresh(); setTimeout(drawFriends, 400) }) } });
    }
    paint(); $('#sx-fq', o).oninput = paint;
    Array.prototype.forEach.call(o.querySelectorAll('#sx-fp button'), function (b) { b.onclick = function () { ffl = b.getAttribute('data-f'); paint() } });
    $('#sx-fsr', o).onclick = function () { go('search') };
  }
  function bub(m) { return '<div class="sx-m ' + (m.r === 'u' ? 'me' : 'ai') + (m.e ? ' err' : '') + '">' + esc(m.t) + '</div>' }
  function drawAiThread(p) {
    fview = p.username; unSet(p.username, 0); var msgs = lsGet(p.username);
    var o = ovMake('sx-v-friends', '<div class="sx-top"><button class="sx-x" id="sx-tb" aria-label="Back">&larr;</button><div class="sx-th">' + avatar(p) + '<div><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div></div><span style="width:38px"></span></div>' +
      '<div class="sx-tnote">You are chatting with @' + esc(p.username) + "'s AI assistant. It only knows their public profile. Your messages stay private to you and are not shown to them.</div>" +
      '<div class="sx-tm" id="sx-tm"></div><form class="sx-tc" id="sx-tf"><input id="sx-ti" placeholder="Message @' + esc(p.username) + "'s AI\" autocomplete=\"off\" maxlength=\"1000\"><button class=\"sx-send\" type=\"submit\" aria-label=\"Send\"><svg viewBox=\"0 0 24 24\"><path d=\"M12 19V5M5 12l7-7 7 7\"/></svg></button></form>");
    var box = $('#sx-tm', o);
    function paint() { box.innerHTML = msgs.length ? msgs.map(bub).join('') : '<div class="sx-empty"><i>&#128075;</i>Say hi to @' + esc(p.username) + "'s AI.<br>Ask about their work, interests or public details.</div>"; box.scrollTop = box.scrollHeight }
    paint(); $('#sx-tb', o).onclick = drawFriends;
    $('#sx-tf', o).onsubmit = function (e) {
      e.preventDefault(); var i = $('#sx-ti', o), t = i.value.trim(); if (!t) return; i.value = '';
      msgs.push({ r: 'u', t: t, ts: Date.now() }); lsSet(p.username, msgs); paint();
      var wait = document.createElement('div'); wait.className = 'sx-m ai typing'; wait.innerHTML = '<i></i><i></i><i></i>'; box.appendChild(wait); box.scrollTop = box.scrollHeight;
      api('/api/social/ask', { username: p.username, message: t }).then(function (r) {
        if (fview !== p.username) { msgs.push(r.ok ? { r: 'b', t: r.j.reply || '(no reply)', ts: Date.now() } : { r: 'b', t: r.j.error || 'Something went wrong. Please try again.', e: 1 }); lsSet(p.username, msgs.filter(function (x) { return !x.e })); if (r.ok) { unSet(p.username, 1); barUpdate() } return }
        msgs.push(r.ok ? { r: 'b', t: r.j.reply || '(no reply)', ts: Date.now() } : { r: 'b', t: r.j.error || 'Something went wrong. Please try again.', e: 1 }); lsSet(p.username, msgs.filter(function (x) { return !x.e })); paint();
      });
    };
  }

  var dmPoll = null;
  function dmTime(ts) { try { return new Date(ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }).toUpperCase() } catch (e) { return '' } }
  function drawThread(p) {
    fview = p.username; unSet(p.username, 0); var msgs = [], last = '', replyTo = null, un = p.username;
    var o = ovMake('sx-v-friends', '<div class="sx-top sx-dmh"><button class="sx-x" id="sx-tb" aria-label="Back">&larr;</button><div class="sx-th">' + avatar(p) + '<div><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div></div><button class="sx-aib" id="sx-ai" aria-label="Ask their AI">Ask AI</button></div>' +
      '<div class="sx-tm" id="sx-tm"></div><div class="sx-rpb" id="sx-rpb" hidden></div><form class="sx-tc sx-dmc" id="sx-tf"><label class="sx-gal" aria-label="Send a photo"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg><input type="file" id="sx-gf" accept="image/*" hidden></label><input id="sx-ti" placeholder="Message..." autocomplete="off" maxlength="2000"><button class="sx-send" type="submit" aria-label="Send">Send</button></form>');
    fview = un;
    var box = $('#sx-tm', o), ti = $('#sx-ti', o), snd = $('.sx-send', o);
    function sync() { snd.style.display = ti.value.trim() ? 'block' : 'none' } ti.oninput = sync; sync();
    function mSig(m) { return JSON.stringify([m.id, m.t, m.re, m.rx, m.pin, m.fw, m.img, m.pend, m.fail]) }
    function mNode(m) {
      var d = document.createElement('div'); d.className = 'sx-dm ' + (m.me ? 'me' : 'them') + (m.pend ? ' sx-pend' : '') + (m.fail ? ' sx-fail' : ''); d.setAttribute('data-id', m.id);
      var rx = {}; (m.rx || []).forEach(function (r) { rx[r.e] = (rx[r.e] || 0) + 1 });
      d.innerHTML = (m.fw ? '<small class="sx-fwd">Forwarded</small>' : '') + (m.re ? '<div class="sx-q">' + esc(m.re.t) + '</div>' : '') + (m.img ? '<img class="sx-pic" data-pic="' + m.id + '" src="/api/social/dm/img?u=' + encodeURIComponent(un) + '&id=' + m.id + '" alt="Photo">' : '') + (m.t ? esc(m.t) : '') + (m.pin ? ' <i class="sx-pn">&#128204;</i>' : '') + (m.fail ? '<small class="sx-fwd" style="color:#ed4956">Not delivered. Tap to retry.</small>' : '') + (Object.keys(rx).length ? '<span class="sx-rx">' + Object.keys(rx).map(function (e) { return e + (rx[e] > 1 ? rx[e] : '') }).join(' ') + '</span>' : '');
      return d;
    }
    function paint(init) { // append-only: update changed nodes, keep scroll, no full re-render
      var near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
      if (!msgs.length) { if (!box.querySelector('.sx-empty')) box.innerHTML = '<div class="sx-empty"><i>&#128075;</i>Say hi to ' + esc(p.name) + '.<br>Only you two can see this chat.</div>'; return }
      var em0 = box.querySelector('.sx-empty'); if (em0) em0.remove();
      var pins = msgs.filter(function (m) { return m.pin }), pb = box.querySelector('.sx-pinb');
      if (pins.length) { if (!pb) { pb = document.createElement('div'); pb.className = 'sx-pinb'; box.insertBefore(pb, box.firstChild) } pb.innerHTML = '&#128204; ' + esc((pins[pins.length - 1].t || 'Photo').slice(0, 80)) } else if (pb) pb.remove();
      var seen = {}, old = {}; box.querySelectorAll('.sx-dm').forEach(function (d) { old[d.getAttribute('data-id')] = d });
      msgs.forEach(function (m) { var s = mSig(m), d = old[m.id]; seen[m.id] = 1; if (d && d.getAttribute('data-sig') === s) { } else { var nd = mNode(m); nd.setAttribute('data-sig', s); if (!init && !d && !m.pend) nd.classList.add('sx-new'); if (d) d.replaceWith(nd); d = nd } box.appendChild(d) });
      Object.keys(old).forEach(function (id) { if (!seen[id]) old[id].remove() });
      if (init) box.scrollTop = box.scrollHeight; else if (near) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }
    var ver = -1, busy = false, quiet = 0, hold = false;
    function schedule() {
      clearTimeout(dmPoll); dmPoll = null;
      if (!document.getElementById('sx-tm') || fview !== un) return;
      var d = document.hidden ? 20000 : (hold ? 0 : 4000); // long-poll holds server-side up to 25s, so re-poll at once; plain 4s only when hold is unavailable
      dmPoll = setTimeout(function () { if (document.querySelector('#sx-lp')) { schedule(); return } load(false) }, d);
    }
    function load(init) {
      if (busy) return; busy = true;
      var w = !document.hidden && ver >= 0;
      api('/api/social/dm/list?u=' + encodeURIComponent(un) + (ver >= 0 ? '&v=' + ver : '') + (w ? '&wait=25' : '')).then(function (r) {
        busy = false; hold = w && r.ok; if (!document.getElementById('sx-tm') || fview !== un) return;
        if (r.ok) {
          if (r.j.same) { quiet++; schedule(); return }
          ver = r.j.v || 0; var tmp = msgs.filter(function (m) { return m.pend || m.fail });
          var had = msgs.length; msgs = (r.j.messages || []).concat(tmp); paint(init); S.dmu[un] = 0;
          quiet = msgs.length > had ? 0 : quiet + 1;
        } else if (init) box.innerHTML = '<div class="sx-empty">' + esc(r.j.error || 'Could not load messages') + '</div>';
        schedule();
      }).catch(function () { busy = false; hold = false; schedule() });
    }
    load(true);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && document.getElementById('sx-tm') && fview === un) { quiet = 0; load(false) } });
    $('#sx-tb', o).onclick = function () { clearTimeout(dmPoll); dmPoll = null; drawFriends() };
    $('#sx-ai', o).onclick = function () { clearTimeout(dmPoll); dmPoll = null; drawAiThread(p) };
    box.addEventListener('error', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('sx-pic')) { var sp = document.createElement('span'); sp.className = 'sx-gone'; sp.textContent = 'Photo no longer available'; t.replaceWith(sp) } }, true);
    box.addEventListener('click', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('sx-pic')) { var v = document.createElement('div'); v.id = 'sx-lp'; v.className = 'sx-pv'; v.innerHTML = '<img src="' + t.src + '" alt="Photo">'; v.onclick = function () { v.remove() }; document.body.appendChild(v) } });
    function shrink(f) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
          try {
            var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height; if (!w || !h) throw new Error('size');
            var mx = 900, k = Math.min(1, mx / Math.max(w, h)), cw = Math.round(w * k), ch = Math.round(h * k), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
            var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); cx.drawImage(im, 0, 0, cw, ch);
            var q = 0.78, d = cv.toDataURL('image/jpeg', q); while (d.length > 140000 && q > 0.35) { q -= 0.08; d = cv.toDataURL('image/jpeg', q) }
            if (d.length > 140000) throw new Error('big'); URL.revokeObjectURL(u); ok(d);
          } catch (e) { URL.revokeObjectURL(u); no(e) }
        };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')) }; im.src = u;
      });
    }
    $('#sx-gf', o).onchange = function () {
      var f = this.files && this.files[0]; this.value = ''; if (!f) return;
      if (!/^image\//.test(f.type || '')) { try { toast('Choose an image file') } catch (x) { } return }
      shrink(f).then(function (d) { var body = { username: un, img: d, text: '' }; if (replyTo) body.re = replyTo.id; setReply(null); return api('/api/social/dm/send', body) }).then(function (r) { if (!r.ok) { try { toast(r.j.error || 'Could not send the photo') } catch (x) { } return } if (r.j && r.j.message) { msgs.push(r.j.message); paint(false) } else load(false) }).catch(function () { try { toast('This photo could not be read. Try another one.') } catch (x) { } });
    };
    function setReply(m) { replyTo = m; var b = $('#sx-rpb', o); if (!m) { b.hidden = true; return } b.hidden = false; b.innerHTML = '<span>Replying to <b>' + (m.me ? 'yourself' : esc(p.name)) + '</b><br><em>' + esc((m.t || 'Photo').slice(0, 70)) + '</em></span><button type="button" aria-label="Cancel reply">&times;</button>'; b.querySelector('button').onclick = function () { setReply(null) }; ti.focus() }
    function sendText(t) {
      var tmp = { id: 'tmp' + Date.now() + Math.floor(Math.random() * 999), me: true, t: t, ts: Date.now(), pend: true };
      if (replyTo) tmp.re = { t: (replyTo.t || 'Photo').slice(0, 140), me: replyTo.me };
      var body = { username: un, text: t }; if (replyTo) body.re = replyTo.id;
      msgs.push(tmp); paint(false); box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); quiet = 0;
      api('/api/social/dm/send', body).then(function (r) {
        msgs = msgs.filter(function (m) { return m.id !== tmp.id });
        if (!r.ok) { tmp.pend = false; tmp.fail = true; msgs.push(tmp); paint(false); try { toast(r.j.error || 'Could not send') } catch (x) { } return }
        if (r.j && r.j.message) { msgs.push(r.j.message); paint(false) } load(false);
      });
    }
    $('#sx-tf', o).onsubmit = function (e) {
      e.preventDefault(); var t = ti.value.trim(); if (!t) return; ti.value = ''; sync(); setReply(null); sendText(t);
    };
    box.addEventListener('click', function (e) { // tap a failed bubble to retry
      var d = e.target.closest('.sx-dm.sx-fail'); if (!d) return;
      var m = msgs.filter(function (x) { return x.id === d.getAttribute('data-id') })[0]; if (!m) return;
      msgs = msgs.filter(function (x) { return x.id !== m.id }); setReply(null); sendText(m.t);
    });
    // long press menu
    var timer = null, sx0 = 0, sy0 = 0;
    function cancel() { clearTimeout(timer); timer = null }
    function down(e) { var b = e.target.closest('.sx-dm'); if (!b) return; var t = e.touches ? e.touches[0] : e; sx0 = t.clientX; sy0 = t.clientY; cancel(); timer = setTimeout(function () { timer = null; var m = msgs.filter(function (x) { return x.id === b.getAttribute('data-id') })[0]; if (m && (m.pend || m.fail)) return; if (m) { if (navigator.vibrate) try { navigator.vibrate(12) } catch (x) { } lpMenu(m) } }, 420) }
    function mv(e) { var t = e.touches ? e.touches[0] : e; if (Math.abs(t.clientX - sx0) > 8 || Math.abs(t.clientY - sy0) > 8) cancel() }
    box.addEventListener('touchstart', down, { passive: true }); box.addEventListener('touchmove', mv, { passive: true }); box.addEventListener('touchend', cancel); box.addEventListener('touchcancel', cancel);
    box.addEventListener('mousedown', down); box.addEventListener('mousemove', mv); box.addEventListener('mouseup', cancel); box.addEventListener('mouseleave', cancel);
    box.addEventListener('contextmenu', function (e) { if (e.target.closest('.sx-dm')) e.preventDefault() });
    function lpClose() { var x = document.getElementById('sx-lp'); if (x) x.remove() }
    function act(path, extra) { return api(path, Object.assign({ username: un }, extra)).then(function (r) { if (!r.ok) { try { toast(r.j.error || 'Failed') } catch (x) { } } load(true); return r }) }
    function lpMenu(m) {
      lpClose(); var d = document.createElement('div'); d.id = 'sx-lp'; var E = ['\u2764\uFE0F', '\uD83D\uDE02', '\uD83D\uDE2E', '\uD83D\uDE22', '\uD83D\uDE21', '\uD83D\uDC4D'], more = ['\uD83D\uDD25', '\uD83D\uDE4F', '\uD83D\uDC4F', '\uD83C\uDF89', '\uD83D\uDE0D', '\uD83E\uDD14', '\uD83D\uDE2D', '\uD83D\uDE0E'];
      var mine = (m.rx || []).filter(function (r) { return r.me })[0], mineE = mine && mine.e;
      d.innerHTML = '<div class="sx-lps"></div><div class="sx-lpc"><div class="sx-lpr" id="sx-lpr">' + E.map(function (e) { return '<button data-e="' + e + '"' + (e === mineE ? ' class="on"' : '') + '>' + e + '</button>' }).join('') + '<button data-more="1" aria-label="More reactions">+</button></div>' +
        '<div class="sx-dm ' + (m.me ? 'me' : 'them') + ' sx-lpm">' + esc(m.t || 'Photo') + '</div>' +
        '<div class="sx-lpa"><div class="sx-lpt">' + dmTime(m.ts) + '</div><button data-a="reply">Reply<i>&#8617;</i></button>' + (m.t ? '<button data-a="forward">Forward<i>&#10148;</i></button><button data-a="copy">Copy<i>&#10063;</i></button>' : '') + '<button data-a="pin">' + (m.pin ? 'Unpin' : 'Pin') + '<i>&#128204;</i></button>' + (m.me ? '<button data-a="unsend" class="red">Unsend<i>&#8634;</i></button>' : '') + '</div></div>';
      document.body.appendChild(d); d.querySelector('.sx-lps').onclick = lpClose;
      d.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.getAttribute('data-more')) { var r = $('#sx-lpr', d); r.innerHTML = more.map(function (e2) { return '<button data-e="' + e2 + '">' + e2 + '</button>' }).join(''); return }
        var em = b.getAttribute('data-e'); if (em) { lpClose(); act('/api/social/dm/react', { id: m.id, emoji: em }); return }
        var a = b.getAttribute('data-a'); lpClose();
        if (a === 'reply') setReply(m);
        else if (a === 'copy') { var done = function () { try { toast('Copied') } catch (x) { } }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.t).then(done, function () { try { toast('Could not copy') } catch (x) { } }); else { var ta = document.createElement('textarea'); ta.value = m.t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done() } catch (x) { } ta.remove() } }
        else if (a === 'pin') act('/api/social/dm/pin', { id: m.id });
        else if (a === 'unsend') act('/api/social/dm/unsend', { id: m.id });
        else if (a === 'forward') fwPick(m);
      };
    }
    function fwPick(m) {
      var con = (S.lists.contacts || []).filter(function (c) { return c.username !== un }); var d = document.createElement('div'); d.id = 'sx-lp';
      d.innerHTML = '<div class="sx-lps"></div><div class="sx-lpc"><div class="sx-lpa" style="max-height:60vh;overflow:auto"><div class="sx-lpt">FORWARD TO</div>' + (con.length ? con.map(function (c) { return '<button data-u="' + esc(c.username) + '">' + esc(c.name) + ' <small>@' + esc(c.username) + '</small></button>' }).join('') : '<div class="sx-lpt">No other friends yet</div>') + '</div></div>';
      document.body.appendChild(d); d.querySelector('.sx-lps').onclick = lpClose;
      d.onclick = function (e) { var b = e.target.closest('button[data-u]'); if (!b) return; lpClose(); api('/api/social/dm/send', { username: b.getAttribute('data-u'), text: m.t, fw: 1 }).then(function (r) { try { toast(r.ok ? 'Forwarded' : (r.j.error || 'Failed')) } catch (x) { } }) };
    }
  }
  setInterval(function () { if (!S.me || !S.complete || document.hidden) return; api('/api/social/dm/unread').then(function (r) { if (r.ok) { S.dmu = r.j.unread || {}; if (typeof barUpdate === 'function') barUpdate() } }) }, 9000);
  function drawSearch() {
    var o = ovMake('sx-v-search', topBar('Search') + '<div class="sx-srch"><input id="sx-sq" placeholder="Search by username, e.g. hilal_k" autocomplete="off" autocapitalize="none" spellcheck="false"></div><div id="sx-sr"><div class="sx-empty"><i>&#128269;</i>Enter a username to find a friend.<br>Type the full username (at least 3 characters).</div></div>');
    var tm = null, box = $('#sx-sr', o);
    function run(v) {
      v = String(v || '').trim().replace(/^@/, '').toLowerCase();
      if (v.length < 3) { box.innerHTML = '<div class="sx-empty"><i>&#128269;</i>Enter a username to find a friend.<br>Type the full username (at least 3 characters).</div>'; return }
      api('/api/social/find?q=' + encodeURIComponent(v)).then(function (r) {
        if (!document.getElementById('sx-sr')) return; var p = r.j.results && r.j.results[0];
        if (!p) { box.innerHTML = '<div class="sx-empty"><i>&#128533;</i>No user found with this username.</div>'; return }
        var act = p.state === 'contact' ? '<button class="sx-btn sm sec" data-op="1">Chat</button>' : p.state === 'sent' ? '<small>Requested</small>' : p.state === 'incoming' ? '<button class="sx-btn sm" data-fa="1">Accept</button>' : '<button class="sx-btn sm" data-fr="1">Add friend</button>';
        box.innerHTML = '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + (p.category ? ' &middot; ' + esc(p.category) : '') + '</small></div><div class="sx-acts">' + act + '</div></div>';
        var b = box.querySelector('[data-fr]'); if (b) b.onclick = function () { b.disabled = true; api('/api/social/request', { username: p.username }).then(function (x) { b.outerHTML = '<small>' + (x.ok ? (x.j.state === 'contact' ? 'Connected' : 'Request sent') : esc(x.j.error || 'Failed')) + '</small>'; refresh() }) };
        var a = box.querySelector('[data-fa]'); if (a) a.onclick = function () { a.disabled = true; api('/api/social/accept', { username: p.username }).then(function () { a.outerHTML = '<small>Connected</small>'; refresh() }) };
        var op = box.querySelector('[data-op]'); if (op) op.onclick = function () { setTab('chat'); drawThread(p) };
      });
    }
    $('#sx-sq', o).oninput = function () { var v = this.value; clearTimeout(tm); tm = setTimeout(function () { run(v) }, 350) };
  }
  function barUpdate() {
    if (!bar) return; var n = ((S.lists || {}).incoming || []).length + ((S.lists || {}).contacts || []).filter(function (p) { return unGet(p.username) }).length, b = $('.sx-bn', bar); if (b) { b.textContent = n > 9 ? '9+' : n; b.hidden = !n }; var cbt = $('.sx-bt[data-n="chat"]', bar); if (cbt) cbt.setAttribute('aria-label', n ? 'Friends, ' + n + ' unread' : 'Friends'); var nreq = ((S.lists || {}).incoming || []).length, pbd = $('.sx-bp', bar); if (pbd) pbd.hidden = !nreq; var pbt = $('.sx-bt[data-n="me"]', bar); if (pbt) pbt.setAttribute('aria-label', nreq ? 'Your profile, ' + nreq + ' friend request' + (nreq > 1 ? 's' : '') : 'Your profile')
    var av = $('.sx-bav', bar), P = S.profile; if (av && P) { if (P.dp) av.style.backgroundImage = 'url(' + P.dp + ')'; av.textContent = P.dp ? '' : (P.name || '?').charAt(0).toUpperCase() }
  }
  function buildBar() {
    if (bar || document.getElementById('sxbar')) return;
    bar = document.createElement('nav'); bar.id = 'sxbar'; bar.setAttribute('aria-label', 'Main navigation');
    bar.innerHTML = '<span class="sx-bi"></span>' + TABS.map(function (t) {
      var inner = t[0] === 'me' ? '<span class="sx-bav">?</span><span class="sx-bn sx-bp" hidden></span>' : IC[t[0]] + (t[0] === 'chat' ? '<span class="sx-bn" hidden>0</span>' : '');
      return '<button type="button" class="sx-bt" data-n="' + t[0] + '" aria-label="' + t[1] + '" title="' + t[1] + '">' + inner + '</button>';
    }).join('');
    document.body.appendChild(bar); document.body.classList.add('sxb');
    Array.prototype.forEach.call(bar.querySelectorAll('.sx-bt'), function (b) { b.onclick = function () { go(b.getAttribute('data-n')) } });
    setTab('home'); barUpdate(); setInterval(barUpdate, 2500);
    var _base = window.innerHeight;
    setInterval(function () {
      var a = document.activeElement, txt = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|range|file|hidden|button|submit)$/i.test(a.type || ''), vv = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      _base = Math.max(_base, window.innerHeight); var shrunk = Math.min(vv, window.innerHeight) < _base * .78;
      document.body.classList.toggle('sxkb', !!(txt || shrunk));
      var th = !!document.querySelector('#sx-tf'), hm = !!document.querySelector('#msgs .m') && !document.querySelector('.sx-vo') && !(document.querySelector('#sx-panel') && document.querySelector('#sx-panel').offsetParent);
      var spg = document.getElementById('setpage'); document.body.classList.toggle('sxch', th || hm || !!(spg && !spg.hidden));
    }, 200);
    document.addEventListener('focusin', function (e) { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) document.body.classList.add('sxkb') });
    document.addEventListener('focusout', function () { setTimeout(function () { var a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) document.body.classList.remove('sxkb') }, 120) });
  }
  var v3 = '@keyframes sxPop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes sxDot{0%,80%,100%{opacity:.25;transform:scale(.8)}40%{opacity:1;transform:scale(1)}}' +
    'html body .sx-ov,html body #sx-gate{background:var(--s1)}' +
    'html body .sx-vo{box-sizing:border-box;padding-bottom:calc(92px + env(safe-area-inset-bottom))}html body .sx-vo .sx-card{display:flex;flex-direction:column;height:100%;padding-bottom:0}html body .sx-vo .sx-list,html body .sx-vo #sx-sr{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}' +
    'html body.sxkb .sx-vo{padding-bottom:0}html body #sx-panel{box-sizing:border-box;padding-bottom:calc(92px + env(safe-area-inset-bottom))}html body.sxkb #sx-panel{padding-bottom:0}' +
    'html body .sx-top{background:var(--s1)}html body .sx-sw{background:rgba(255,255,255,.75);box-shadow:0 6px 20px rgba(90,50,160,.07)}' +
    'html body .sx-tabs{background:var(--s1)}' +
    'html body .sx-row{margin:6px 12px;padding:10px 12px;background:rgba(255,255,255,.78);border-radius:18px;box-shadow:0 4px 16px rgba(90,50,160,.06)}html body .sx-srch input{background:rgba(255,255,255,.85);box-shadow:0 4px 16px rgba(90,50,160,.07)}' +
    'html body .sx-sec{padding:16px 18px 4px;font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:var(--mut);font-weight:700}html body .sx-kv{background:rgba(255,255,255,.7);border-top:0;margin:2px 16px;padding:9px 14px;border-radius:12px;font-size:13.5px}' +
    'html body .sx-hic{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,var(--s2),var(--s2));color:var(--ac);flex:none}html body .sx-hic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}html body .sx-hr.cur{box-shadow:0 0 0 2px var(--ac),0 4px 16px rgba(90,50,160,.1)}' +
    'html body .sx-th{display:flex;align-items:center;gap:10px;flex:1;min-width:0}html body .sx-th .sx-av{width:38px;height:38px;font-size:14px}html body .sx-th>div{min-width:0}html body .sx-th b{display:block;font-size:15.5px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html body .sx-th small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}html body .sx-th small{color:var(--mut);font-size:12.5px}' +
    'html body .sx-tnote{margin:10px 16px 0;padding:10px 14px;border-radius:14px;background:rgba(255,255,255,.7);font-size:12.5px;line-height:1.4;color:var(--mut)}' +
    'html body .sx-tm{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 16px;display:flex;flex-direction:column;gap:8px}' +
    'html body .sx-m{max-width:80%;padding:10px 14px;border-radius:20px;font-size:15.5px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;animation:sxPop .22s cubic-bezier(.2,.8,.2,1) both;transform-origin:bottom}' +
    'html body .sx-m.me{align-self:flex-end;background:linear-gradient(135deg,var(--ac),var(--ac));color:#fff;border-bottom-right-radius:6px}html body .sx-m.ai{align-self:flex-start;background:var(--s1);color:var(--tx);border-bottom-left-radius:6px;box-shadow:0 3px 12px rgba(90,50,160,.08)}html body .sx-m.err{color:#ed4956}' +
    'html body .sx-m.typing{display:flex;gap:4px;padding:14px 16px}html body .sx-m.typing i{width:7px;height:7px;border-radius:50%;background:var(--mut);animation:sxDot 1.2s infinite}html body .sx-m.typing i:nth-child(2){animation-delay:.15s}html body .sx-m.typing i:nth-child(3){animation-delay:.3s}' +
    'html body .sx-tc{display:flex;gap:8px;padding:8px 12px 10px;align-items:center;box-sizing:border-box;width:100%;max-width:100vw}html body .sx-tc input{flex:1 1 0;min-width:0;box-sizing:border-box;border:0;background:rgba(255,255,255,.92);border-radius:999px;padding:13px 18px;font-size:16px;outline:none;box-shadow:0 4px 16px rgba(90,50,160,.1)}' +
    'html body .sx-send{width:46px;height:46px;border-radius:50%;background:linear-gradient(135deg,var(--ac),var(--ac));box-shadow:0 6px 16px rgba(128,185,24,.35);display:grid;place-items:center;border:0;flex:none}html body .sx-send svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}' +
    /* bar */
    '#sxbar{position:fixed;z-index:9500;left:50%;bottom:calc(env(safe-area-inset-bottom) + 12px);width:min(calc(100% - 28px),400px);height:62px;transform:translateX(-50%);display:flex;align-items:center;padding:6px;border-radius:32px;' +
    'background:linear-gradient(135deg,rgba(243,233,255,.66),rgba(255,236,224,.66));-webkit-backdrop-filter:blur(24px) saturate(190%);backdrop-filter:blur(24px) saturate(190%);border:1px solid rgba(255,255,255,.75);' +
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(120,90,180,.08),0 12px 32px rgba(90,50,160,.22),0 2px 6px rgba(0,0,0,.06);transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s;animation:sxBarIn .5s cubic-bezier(.2,.9,.3,1.2) both;box-sizing:border-box}' +
    '@keyframes sxBarIn{from{opacity:0;transform:translateX(-50%) translateY(30px) scale(.94)}to{opacity:1;transform:translateX(-50%)}}' +
    'body.sxkb #sxbar{opacity:0;pointer-events:none;transform:translateX(-50%) translateY(90px)}' +
    '#sxbar .sx-bi{position:absolute;left:6px;top:6px;bottom:6px;width:calc((100% - 12px) / 5);border-radius:26px;background:linear-gradient(135deg,rgba(255,255,255,.95),rgba(255,255,255,.55));box-shadow:0 4px 14px rgba(110,80,200,.22),inset 0 1px 0 #fff;transition:transform .42s cubic-bezier(.3,1.35,.5,1);pointer-events:none}' +
    '#sxbar .sx-bt{position:relative;flex:1;height:50px;border:0;background:none;display:grid;place-items:center;color:var(--mut);padding:0;border-radius:26px;-webkit-tap-highlight-color:transparent;transition:color .25s,transform .18s}#sxbar .sx-bt.on{color:var(--bg)}#sxbar .sx-bt:active{transform:scale(.88)}' +
    '#sxbar svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}#sxbar .sx-bt.on svg{stroke-width:2.3}' +
    '#sxbar .sx-bn{position:absolute;top:3px;left:50%;margin-left:5px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#ff3040;color:#fff;font:700 11.5px/19px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px rgba(255,255,255,.9),0 2px 6px rgba(255,48,64,.45);animation:sxPop .3s cubic-bezier(.2,1.4,.4,1) both}#sxbar .sx-bn[hidden]{display:none}' +
    '#sxbar .sx-bav{width:30px;height:30px;border-radius:50%;background:var(--line) center/cover;display:grid;place-items:center;color:#fff;font:700 13px system-ui,sans-serif;box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 0 3.5px var(--line);transition:box-shadow .25s}#sxbar .sx-bt.on .sx-bav{box-shadow:0 0 0 2px #fff,0 0 0 3.5px var(--ac2)}' +
    'html body .sx-rq{flex-wrap:wrap;align-items:center;row-gap:12px}html body .sx-rq .sx-who{flex:1 1 0;min-width:0}html body .sx-rq .sx-who b,html body .sx-rq .sx-who .sx-h,html body .sx-rq .sx-who small{white-space:normal;overflow:visible;text-overflow:clip;display:block;overflow-wrap:anywhere}html body .sx-rq .sx-who .sx-h{font-size:14px;color:var(--tx);font-weight:500}html body .sx-rq .sx-acts{flex:1 1 100%;gap:10px}html body .sx-rq .sx-acts .sx-btn.sm{flex:1;height:42px;border-radius:12px;padding:0}html body .sx-rq .sx-acts .sx-btn.sec{background:rgba(120,120,128,.14)}' +
    'html body .sx-ig{display:flex;align-items:center;gap:18px;padding:18px 18px 4px}html body .sx-avb{width:92px;height:92px;font-size:32px}html body .sx-ring{padding:3px}html body .sx-igr{flex:1;min-width:0}html body .sx-ign{font:800 21px/1.2 -apple-system,BlinkMacSystemFont,Roboto,sans-serif;letter-spacing:-.4px;overflow-wrap:anywhere;color:var(--tx)}html body .sx-igu{font-size:15px;color:var(--tx);margin:2px 0 6px}html body .sx-igr .sx-pill{display:inline-block;padding:3px 12px;border-radius:999px;background:linear-gradient(135deg,var(--s2),var(--s2));color:var(--ac);font-size:12.5px;font-weight:700;text-transform:capitalize}' +
    'html body .sx-igs{justify-content:flex-start;gap:26px;padding:10px 20px 4px;text-align:left}html body .sx-igs b{font-size:18px}html body .sx-btns{display:flex;gap:8px;padding:12px 16px 14px}html body .sx-btns .sx-btn{flex:1;height:40px;border-radius:12px;font-size:13.5px;padding:0;margin:0}html body .sx-btns .sx-btn.sec{background:rgba(120,120,128,.14)}' +
    'html body .sx-igt{background:rgba(255,255,255,.55)}html body .sx-igt .sx-tab{display:flex;flex-direction:column;align-items:center;gap:3px;padding:10px 4px 8px;text-transform:none;letter-spacing:0;font-size:11.5px}html body .sx-igt .sx-tab svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}html body .sx-igt .sx-tab .sx-n{position:absolute;top:4px;left:50%;margin-left:6px}html body .sx-note2{margin:8px 18px 0;font-size:12.5px;line-height:1.45;color:var(--mut)}html body .sx-mp{max-width:90%;margin:6px 16px;display:block}html body .sx-mp.me{margin-left:auto;width:fit-content}' +
    'html body .sx-inh{display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top) + 14px) 18px 8px}html body .sx-inh b{font:800 28px/1.1 -apple-system,BlinkMacSystemFont,Roboto,sans-serif;letter-spacing:-.8px;color:var(--tx)}html body .sx-inb{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 1px #fff,0 4px 14px rgba(90,50,160,.12);color:var(--tx)}html body .sx-inb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    'html body .sx-isr{display:flex;align-items:center;gap:10px;margin:6px 16px 10px;padding:0 16px;height:46px;border-radius:23px;background:rgba(255,255,255,.62);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:inset 0 1px 1px #fff,0 2px 10px rgba(90,50,160,.08)}html body .sx-isr svg{width:19px;height:19px;fill:none;stroke:var(--mut);stroke-width:2;stroke-linecap:round;flex:none}html body .sx-isr input{flex:1;border:0;background:transparent;outline:none;font-size:16px;color:var(--tx);min-width:0}' +
    'html body .sx-pills{display:flex;gap:8px;padding:2px 16px 8px;overflow-x:auto;scrollbar-width:none}html body .sx-pills button{flex:none;height:36px;padding:0 16px;border-radius:18px;border:1px solid rgba(120,100,170,.25);background:rgba(255,255,255,.5);font-size:14px;font-weight:700;color:var(--s2)}html body .sx-pills button.on{background:linear-gradient(135deg,var(--ac),var(--ac));border-color:transparent;color:#fff;box-shadow:0 4px 12px rgba(128,185,24,.3)}html body .sx-pills i{font-style:normal;display:inline-block;min-width:18px;padding:0 5px;margin-left:4px;border-radius:9px;background:#ff3040;color:#fff;font-size:11.5px;line-height:18px}' +
    'html body .sx-ir{background:transparent;box-shadow:none;margin:0;border-radius:0;padding:10px 16px}html body .sx-ir:active{background:rgba(255,255,255,.5)}html body .sx-ir .sx-who b{font-size:16px}html body .sx-ir .sx-who small{font-size:14px;color:var(--mut)}html body .sx-ir.unr .sx-who b,html body .sx-ir.unr .sx-who small{color:var(--tx);font-weight:700}html body .sx-udot{width:11px;height:11px;border-radius:50%;background:var(--ac);flex:none;box-shadow:0 0 0 3px rgba(128,185,24,.18)}html body .sx-pn{font-size:14px;flex:none}html body .sx-ir.cur .sx-who b{color:var(--ac)}' +
    'html body .sx-ia{background:var(--s1);display:grid;place-items:center;overflow:hidden}html body .sx-ia img{width:70%;height:70%;border-radius:12px}html body .sx-ir .sx-av{width:56px;height:56px}' +
    'html body button.sx-dpr{border:0;appearance:none;-webkit-appearance:none;cursor:pointer;-webkit-tap-highlight-color:transparent}html body .sx-dpdt{width:100%;font-size:11px;color:var(--mut);text-align:center}html body .sx-dpdt summary{cursor:pointer;list-style:none;padding:2px}html body .sx-dpdt summary::-webkit-details-marker{display:none}' +
    'html body .sx-psh{position:fixed;inset:0;z-index:9600;display:flex;align-items:flex-end;opacity:0;transition:opacity .2s}html body .sx-psh.on{opacity:1}html body .sx-pbk{position:absolute;inset:0;background:rgba(20,10,40,.35)}html body .sx-pp{position:relative;width:100%;padding:8px 14px calc(env(safe-area-inset-bottom) + 14px);border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(250,244,255,.9));-webkit-backdrop-filter:blur(22px) saturate(180%);backdrop-filter:blur(22px) saturate(180%);box-shadow:inset 0 1px 1px #fff,0 -10px 40px rgba(60,20,120,.2);transform:translateY(40px);transition:transform .22s}html body .sx-psh.on .sx-pp{transform:none}' +
    'html body .sx-pg{display:block;width:40px;height:5px;border-radius:3px;background:rgba(0,0,0,.18);margin:4px auto 10px}html body .sx-pp>b{display:block;text-align:center;font:700 16px -apple-system,Roboto,sans-serif;color:var(--tx);margin-bottom:6px}html body .sx-prow{position:relative;display:flex;align-items:center;gap:14px;padding:16px 10px;border-radius:14px;font:500 17px -apple-system,Roboto,sans-serif;color:var(--tx)}html body .sx-prow:active{background:rgba(120,100,170,.14)}html body .sx-prow svg{width:26px;height:26px;fill:none;stroke:var(--tx);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}html body .sx-prow input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:0;cursor:pointer}html body .sx-pcn{width:100%;margin-top:6px;height:50px;border-radius:25px;border:0;background:rgba(255,255,255,.7);font:700 16px -apple-system,Roboto,sans-serif;color:var(--s2)}' +
    'html body .sx-crop{position:fixed;inset:0;z-index:9800;background:var(--tx);color:#fff;touch-action:none}html body .sx-crop canvas{position:absolute;inset:0;width:100%;height:100%}html body .sx-ctop{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top) + 12px) 14px 8px}html body .sx-ctop b{font:700 16px -apple-system,Roboto,sans-serif}html body .sx-cx{width:44px;height:44px;border:0;background:transparent;color:#fff;font-size:34px;line-height:1}html body .sx-ck{width:46px;height:46px;border-radius:50%;border:0;background:var(--ac);display:grid;place-items:center;box-shadow:0 4px 16px rgba(128,185,24,.5)}html body .sx-ck svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}html body .sx-cbot{position:absolute;left:0;right:0;bottom:0;padding:12px 28px calc(env(safe-area-inset-bottom) + 22px);text-align:center}html body .sx-cbot input{width:100%}html body .sx-cbot small{display:block;margin-top:8px;color:var(--mut);font-size:12.5px}' +

    'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}html,body{min-height:100%;background:var(--s2)}' +
    '@media(max-width:430px){html body .empty h1{font-size:20px;line-height:25px;margin-bottom:16px}html body header .ttl b,html body header .ttl{font-size:16px}html body .sx-inh b{font-size:24px}html body .sx-isr{height:42px;margin:4px 14px 8px}html body .sx-isr input{font-size:15px}html body .sx-pills button{height:32px;font-size:13px;padding:0 14px}html body .sx-ir .sx-who b{font-size:15px}html body .sx-ir .sx-who small{font-size:13px}html body .sx-ir .sx-av{width:50px;height:50px}html body .sx-f input:not([type=hidden]),html body .sx-gate .sx-f textarea{font-size:15.5px;padding-top:34px;min-height:64px}html body .sx-f>label{font-size:10.5px}html body .sx-gate h1{font-size:25px}html body .sx-sub{font-size:14px}html body .sx-btn{font-size:15px}html body .sx-sel select{font-size:15px;height:44px}html body .sx-dp{width:96px;height:96px}html body .sx-chip{font-size:13.5px}html body .sx-m{font-size:15px}html body .sx-top b{font-size:16px}html body .sx-kv{font-size:14px}html body .sx-head h2,html body .sx-head b{font-size:17px}html body .sx-stat b{font-size:16px}}' +
    'html body.sxch #sxbar{display:none!important}html body.sxch footer{bottom:0!important}html body.sxch #chat{padding-bottom:230px}html body.sxch .sx-vo .sx-tc{margin-bottom:0}html body.sxch .sx-vo{padding-bottom:0}' +
    'html body.sxkb #sxbar{display:none!important}html body.sxb #chat{padding-top:64px}@media(max-height:560px){html body.sxkb .empty{display:none}}' +
    'html body .sx-dob{gap:6px}html body .sx-sel{min-width:0;flex:1 1 0}html body .sx-sel.wide{flex:1.6 1 0}html body .sx-dob .sx-sel:last-child{flex:1.25 1 0}html body .sx-sel:after{display:none}html body .sx-sel select{padding:0 8px 0 12px;font-size:15.5px;text-overflow:clip;min-width:0}html body .sx-f.sx-dobf{padding:34px 8px 4px}' +
    'html body .sx-f>label{top:10px;line-height:1.2}html body .sx-f input:not([type=hidden]),html body .sx-gate .sx-f textarea{padding-top:36px;min-height:68px}html body .sx-f textarea{min-height:92px}' +
    'html body .sx-th>div{min-width:0;flex:1}html body .sx-th b,html body .sx-th small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html body .sx-th small{margin-top:1px}' +
    'html body:has(#sx-gate) #sxbar{display:none!important}' +
    '@media(min-width:900px){#sxbar{display:none}}@media(max-width:899px){body.sxb main{padding-bottom:calc(80px + env(safe-area-inset-bottom))}body.sxb.sxkb main{padding-bottom:0}}' +

    'html body .sx-dmh .sx-th{flex:1;display:flex;align-items:center;gap:10px;min-width:0}html body .sx-aib{flex:none;height:34px;padding:0 14px;border-radius:17px;background:var(--s2);font-size:13.5px;font-weight:700;color:var(--tx)}' +
    'html body .sx-dm{position:relative;max-width:78%;padding:11px 16px;border-radius:22px;font-size:16px;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;margin:2px 0}' +
    'html body .sx-dm.me{align-self:flex-end;color:#fff;background:linear-gradient(160deg,var(--ac) 0%,var(--ac2) 100%);border-bottom-right-radius:6px}html body .sx-dm.them{align-self:flex-start;color:var(--tx);background:var(--s2);border-bottom-left-radius:6px}' +
    'html body .sx-q{font-size:13px;opacity:.8;border-left:3px solid rgba(128,128,128,.6);padding-left:8px;margin-bottom:5px;max-height:38px;overflow:hidden}html body .sx-fwd{display:block;font-size:11.5px;opacity:.75;margin-bottom:3px}html body .sx-pn{font-style:normal;font-size:12px}' +
    'html body .sx-rx{position:absolute;bottom:-12px;right:10px;background:var(--s1);color:var(--tx);border-radius:12px;padding:1px 7px;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.18)}html body .sx-dm:has(.sx-rx){margin-bottom:14px}' +
    'html body .sx-pinb{align-self:center;font-size:12.5px;background:var(--s2);color:var(--tx);border-radius:14px;padding:5px 12px;margin-bottom:6px;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    'html body .sx-dmc{background:var(--s1)}html body .sx-dmc input{background:var(--s2)!important;border-radius:26px!important;height:46px;padding:0 18px!important;font-size:16px!important;border:0!important;flex:1 1 0;min-width:0;box-sizing:border-box}html body .sx-dmc .sx-send{display:none;flex:none;width:auto!important;height:auto!important;background:transparent!important;box-shadow:none!important;color:var(--ac)!important;font-weight:800;font-size:16px;padding:0 10px}' +
    'html body .sx-rpb[hidden]{display:none}html body .sx-rpb{display:flex;align-items:center;gap:10px;padding:8px 16px;background:var(--s2);font-size:13px;color:var(--tx);border-top:1px solid var(--s2)}html body .sx-rpb span{flex:1;min-width:0}html body .sx-rpb em{font-style:normal;color:var(--mut);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html body .sx-rpb button{font-size:24px;color:var(--mut);width:32px;height:32px}' +
    'html body #sx-lp{position:fixed;inset:0;z-index:9800}html body .sx-lps{position:absolute;inset:0;background:rgba(245,245,248,.72);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}html body .sx-lpc{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:12px;padding:0 16px;max-height:100%;overflow:auto}' +
    'html body .sx-lpr{display:flex;align-items:center;justify-content:space-between;background:var(--s1);border-radius:34px;padding:10px 12px;box-shadow:0 6px 24px rgba(0,0,0,.12)}html body .sx-lpr button{font-size:28px;line-height:1;width:42px;height:42px;border-radius:50%}html body .sx-lpr button.on{background:var(--s2)}html body .sx-lpr button[data-more]{font-size:26px;color:var(--mut);background:var(--s2)}' +
    'html body .sx-lpm{align-self:center;max-width:90%;margin:0}html body .sx-lpm.me{align-self:flex-end}html body .sx-lpm.them{align-self:flex-start}' +
    'html body .sx-lpa{background:var(--s1);border-radius:20px;padding:6px 0;box-shadow:0 6px 24px rgba(0,0,0,.12);width:min(78%,300px);align-self:flex-end}html body .sx-lpt{font-size:13px;font-weight:600;color:var(--mut);padding:12px 18px 6px}html body .sx-lpa button{display:flex;align-items:center;justify-content:space-between;width:100%;height:50px;padding:0 18px;font-size:17px;color:var(--tx);text-align:left;background:transparent}html body .sx-lpa button i{font-style:normal;font-size:19px;color:var(--tx)}html body .sx-lpa button.red{color:#e0245e}html body .sx-lpa button small{color:var(--mut);font-size:13px}' +
    'html body #sx-panel .sx-top{background:#fff!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;border-bottom:0!important}html body #sx-panel .sx-top b{font-size:20px;font-weight:700}html body #sx-menu{width:44px;height:44px;margin-right:2px}' +
    'html body .sx-acc{display:flex;align-items:center;gap:12px;width:100%;padding:12px 6px;background:var(--s1);text-align:left;font-size:15px;font-weight:600;color:var(--tx)}html body .sx-acc .sx-ava{width:40px;height:40px;border-radius:50%;background:var(--s2);display:grid;place-items:center;font-weight:700;color:var(--tx);flex:none}html body .sx-acc .sx-tick{margin-left:auto;color:var(--ac);font-size:18px}html body .sx-acc small{display:block;font-weight:400;color:var(--mut)}html body .sx-ain{width:100%;border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:14px;margin:6px 0;background:var(--s2);box-sizing:border-box}html body #sx-qr{position:fixed;inset:0;z-index:9900;overflow:auto}html body .sx-qbg{position:absolute;inset:0}html body .sx-qx{position:absolute;top:calc(env(safe-area-inset-top) + 14px);left:16px;color:#fff;font-size:40px;line-height:1;z-index:2}html body .sx-qpill{position:absolute;top:calc(env(safe-area-inset-top) + 22px);left:50%;transform:translateX(-50%);border:2px solid rgba(255,255,255,.85);color:#fff;border-radius:999px;padding:6px 18px;font-size:13px;font-weight:700;letter-spacing:3px;cursor:pointer;z-index:2}html body .sx-qcard{position:relative;margin:calc(env(safe-area-inset-top) + 110px) auto 0;background:var(--s1);border-radius:30px;padding:24px 24px 18px;width:min(78vw,330px);box-sizing:border-box}html body .sx-qcard canvas{width:100%;height:auto;display:block}html body .sx-quser{text-align:center;font-size:21px;font-weight:800;margin-top:12px;letter-spacing:.2px}html body .sx-qacts{position:relative;margin:22px auto 30px;background:var(--s1);border-radius:24px;width:min(78vw,330px);display:flex;justify-content:space-around;padding:16px 8px 14px;box-sizing:border-box}html body .sx-qb{display:flex;flex-direction:column;align-items:center;gap:8px;background:var(--s1);font-size:13px;font-weight:600;color:var(--tx)}html body .sx-qb i{display:grid;place-items:center;width:56px;height:56px;border:1.5px solid var(--line);border-radius:50%}html body .sx-qb svg{width:26px;height:26px}html body .sx-swb{display:inline-flex;align-items:center;gap:6px;background:transparent;font-size:20px;font-weight:700;color:var(--tx);padding:0;max-width:100%}' +
    'html body .sx-gal{display:flex;align-items:center;justify-content:center;width:44px;height:46px;flex:none;cursor:pointer}html body .sx-pic{display:block;max-width:100%;width:230px;border-radius:14px;margin:-4px 0 2px;background:var(--s2);min-height:60px}html body .sx-gone{font-size:13px;opacity:.7;font-style:italic}html body .sx-dm{transition:opacity .15s}html body .sx-dm.sx-new{animation:sxin .18s ease-out}@keyframes sxin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}html body .sx-dm.sx-pend{opacity:.55}html body .sx-dm.sx-fail{opacity:.8;box-shadow:0 0 0 1.5px #ed4956}html body .sx-pv{display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.92)}html body .sx-pv img{max-width:100%;max-height:100%}' +
    '@media (prefers-reduced-motion:reduce){#sxbar,#sxbar .sx-bi,#sxbar .sx-bt,html body .sx-m{animation:none;transition:none}}';
  var vs3 = document.createElement('style'); vs3.id = 'sx-v3'; vs3.textContent = v3; document.head.appendChild(vs3);
  var v4 = 'html body #sxbar{background:linear-gradient(135deg,rgba(200,180,255,.16),rgba(255,200,170,.14)),rgba(255,255,255,.04);-webkit-backdrop-filter:blur(14px) saturate(240%) contrast(1.05);backdrop-filter:blur(14px) saturate(240%) contrast(1.05);border:1px solid rgba(255,255,255,.5);' +
    'box-shadow:inset 0 2px 1px -1px rgba(255,255,255,1),inset 0 -2px 2px -1px rgba(255,255,255,.55),inset 0 0 22px rgba(255,255,255,.28),0 14px 34px rgba(40,30,120,.24),0 2px 8px rgba(0,0,0,.08);isolation:isolate}' +
    'html body #sxbar:before{content:"";position:absolute;left:10px;right:10px;top:2px;height:46%;border-radius:30px 30px 60% 60%/30px 30px 24px 24px;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none;z-index:0}' +
    'html body #sxbar:after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;background:linear-gradient(140deg,rgba(255,255,255,.95),rgba(255,255,255,0) 38%,rgba(255,255,255,0) 62%,rgba(255,255,255,.8));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none;z-index:3}' +
    'html body #sxbar .sx-bi{z-index:1;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.16));-webkit-backdrop-filter:blur(4px) brightness(1.12);backdrop-filter:blur(4px) brightness(1.12);box-shadow:inset 0 1.5px 1px rgba(255,255,255,.95),inset 0 -1px 2px rgba(255,255,255,.4),0 3px 12px rgba(60,40,140,.2)}' +
    'html body #sxbar .sx-bt{z-index:2;color:var(--s2);filter:drop-shadow(0 1px 0 rgba(255,255,255,.7))}html body #sxbar .sx-bt.on{color:var(--bg)}' +
    '@media(max-width:899px){html body.sxb main{padding-bottom:0;position:relative}html body.sxb footer{position:absolute;left:0;right:0;bottom:calc(94px + env(safe-area-inset-bottom));padding-bottom:0;background:transparent;z-index:5}html body.sxb.sxkb footer{bottom:0;padding-bottom:calc(env(safe-area-inset-bottom) + 8px)}html body.sxb #chat{padding-bottom:calc(230px + env(safe-area-inset-bottom))}html body.sxb .note{display:none}}' +
    'html body .sx-vo{padding-bottom:0}html body.sxkb .sx-vo{padding-bottom:0}html body .sx-vo .sx-list,html body .sx-vo #sx-sr{padding-bottom:calc(100px + env(safe-area-inset-bottom))}html body .sx-vo .sx-tc{margin-bottom:calc(84px + env(safe-area-inset-bottom))}html body.sxkb .sx-vo .sx-tc{margin-bottom:0}html body #sx-panel{padding-bottom:0}html body #sx-panel .sx-card{padding-bottom:calc(100px + env(safe-area-inset-bottom))}';
  var vs4 = document.createElement('style'); vs4.id = 'sx-v4'; vs4.textContent = v4; document.head.appendChild(vs4);
  var vs6 = document.createElement('style'); vs6.id = 'sx-lg'; vs6.textContent = ":root{--lg-h:64px;--lg-blur:24px;--lg-sat:165%;--lg-ink:#0B2027;--lg-border:rgba(255,255,255,.55)}html body #sxbar{height:var(--lg-h);width:min(calc(100% - 24px),400px);padding:6px;gap:0;isolation:isolate;overflow:visible;background:linear-gradient(110deg,rgba(255,255,255,.25),rgba(230,245,255,.15) 48%,rgba(255,255,255,.22)),rgba(245,249,255,.30);-webkit-backdrop-filter:blur(var(--lg-blur)) saturate(var(--lg-sat));backdrop-filter:blur(var(--lg-blur)) saturate(var(--lg-sat));border:1px solid var(--lg-border);box-shadow:0 14px 40px rgba(15,25,40,.16),0 2px 8px rgba(15,25,40,.08)}html body #sxbar:before{content:\"\";position:absolute;inset:0;left:0;right:0;top:0;height:auto;border-radius:inherit;pointer-events:none;z-index:0;background:linear-gradient(180deg,rgba(255,255,255,.42) 0%,rgba(255,255,255,.13) 22%,transparent 58%);opacity:.72}html body #sxbar:after{content:\"\";position:absolute;inset:1px;padding:0;border-radius:inherit;pointer-events:none;z-index:0;background:none;-webkit-mask:none;mask:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.52),inset 0 -1px 0 rgba(255,255,255,.12)}html body #sxbar .sx-bi{z-index:1;-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(255,255,255,.46);box-shadow:inset 0 1px 0 rgba(255,255,255,.75),0 2px 8px rgba(15,25,40,.10)}html body #sxbar .sx-bt{z-index:2;min-width:44px;min-height:44px;height:50px;color:var(--lg-ink);filter:none;outline:0}html body #sxbar .sx-bt.on{color:var(--lg-ink)}html body #sxbar svg{width:27px;height:27px;stroke-width:2.1}html body #sxbar .sx-bt.on svg{stroke-width:2.1}@media(hover:hover){html body #sxbar .sx-bt:not(.on):hover{background:rgba(255,255,255,.22)}}html body #sxbar .sx-bt:focus-visible{outline:2px solid currentColor;outline-offset:-4px}html body #sxbar .sx-bt:active{transform:scale(.94)}html body #sxbar .sx-bn{top:auto;bottom:11px;left:50%;margin-left:7px;min-width:10px;width:10px;height:10px;padding:0;border-radius:50%;font-size:0;line-height:0;background:#F04452;box-shadow:0 0 0 1.5px rgba(255,255,255,.6);animation:none}html body #sxbar .sx-bn[hidden]{display:none}html body #sxbar .sx-bav{width:32px;height:32px;box-sizing:border-box;border:2px solid #0B2027;box-shadow:inset 0 0 0 2px rgba(255,255,255,.92);outline:0;background-clip:padding-box}html body #sxbar .sx-bt.on .sx-bav{border-color:#0B2027}body.dark{--lg-ink:#EEF3DA;--lg-border:rgba(255,255,255,.18)}html body.dark #sxbar{background:linear-gradient(110deg,rgba(255,255,255,.10),rgba(180,200,255,.05) 48%,rgba(255,255,255,.08)),rgba(24,24,26,.38);box-shadow:0 14px 40px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.3)}html body.dark #sxbar:before{opacity:.22}html body.dark #sxbar:after{box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(255,255,255,.05)}html body.dark #sxbar .sx-bi{background:rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 2px 8px rgba(0,0,0,.3)}html body.dark #sxbar .sx-bt{color:#EEF3DA}html body.dark #sxbar .sx-bt.on{color:#EEF3DA}html body.dark #sxbar .sx-bav,html body.dark #sxbar .sx-bt.on .sx-bav{border-color:#EEF3DA;box-shadow:inset 0 0 0 2px rgba(20,20,19,.9)}@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){html body #sxbar{background:rgba(247,249,252,.92)}html body.dark #sxbar{background:rgba(31,30,29,.94)}}@media(prefers-reduced-transparency:reduce){html body #sxbar{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(245,248,252,.94);border-color:rgba(20,35,50,.22)}html body.dark #sxbar{background:rgba(31,30,29,.96);border-color:rgba(255,255,255,.2)}}@media(prefers-reduced-motion:reduce){html body #sxbar .sx-bt:active{transform:none}}@media(max-width:380px){html body #sxbar svg{width:24px;height:24px}}"; document.head.appendChild(vs6);
  (function () {
    var q = document.createElement('style'); q.id = 'sx-lq'; q.textContent = "html.lgx body #sxbar{-webkit-backdrop-filter:url(#sx-lens) blur(5px) saturate(170%) brightness(1.04);backdrop-filter:url(#sx-lens) blur(5px) saturate(170%) brightness(1.04)}html.lgx body .pop.lgpop{-webkit-backdrop-filter:url(#sx-lens) blur(5px) saturate(170%) brightness(1.04);backdrop-filter:url(#sx-lens) blur(5px) saturate(170%) brightness(1.04)}html body #sxbar{box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(255,255,255,.14),0 14px 40px rgba(15,25,40,.16),0 2px 8px rgba(15,25,40,.08)}html body #sxbar:after,html body .pop.lgpop:after{inset:0;padding:1.5px;box-shadow:none;background:linear-gradient(140deg,rgba(255,255,255,.98),rgba(255,255,255,0) 36%,rgba(255,255,255,0) 64%,rgba(255,255,255,.85));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask-composite:exclude;transition:opacity .2s}html body.dark #sxbar:after,html body.dark .pop.lgpop:after{background:linear-gradient(140deg,rgba(255,255,255,.7),rgba(255,255,255,0) 36%,rgba(255,255,255,0) 64%,rgba(255,255,255,.5));box-shadow:none}html body #sxbar .sx-bi{transition:transform .6s cubic-bezier(.3,1.35,.5,1),scale .35s cubic-bezier(.3,1.5,.5,1);will-change:transform}html body #sxbar .sx-bi.mv{scale:1.16 .9}html body #sxbar:has(.sx-bt:active) .sx-bi{scale:.9 .86}html body #sxbar:before{transition:opacity .25s}html body #sxbar{transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s,scale .4s cubic-bezier(.3,1.5,.5,1)}html body #sxbar.sc{scale:.985 .965}html body #sxbar.sc:before{opacity:1}@supports (transition-timing-function:linear(0,0.066,0.222,0.412,0.601,0.765,0.895,0.987,1.044,1.074,1.083,1.079,1.066,1.05,1.035,1.021,1.01,1.002,0.997,0.994,0.993,0.993,0.994,0.996,0.997,0.998,0.999,1,1,1,1.001,1.001,1,1,1)){html body #sxbar .sx-bi{transition-timing-function:linear(0,0.06,0.207,0.396,0.593,0.772,0.92,1.03,1.101,1.138,1.148,1.138,1.115,1.087,1.058,1.032,1.01,0.995,0.985,0.979,0.978,0.98,0.983,0.987,0.992,0.996,0.999,1.001,1.002,1.003,1.003,1.003,1.002,1.002,1),cubic-bezier(.3,1.5,.5,1)}html body #sxbar{transition-timing-function:cubic-bezier(.2,.8,.2,1),linear,linear(0,0.06,0.207,0.396,0.593,0.772,0.92,1.03,1.101,1.138,1.148,1.138,1.115,1.087,1.058,1.032,1.01,0.995,0.985,0.979,0.978,0.98,0.983,0.987,0.992,0.996,0.999,1.001,1.002,1.003,1.003,1.003,1.002,1.002,1)}html body .pop.lgpop{animation-timing-function:linear(0,0.06,0.207,0.396,0.593,0.772,0.92,1.03,1.101,1.138,1.148,1.138,1.115,1.087,1.058,1.032,1.01,0.995,0.985,0.979,0.978,0.98,0.983,0.987,0.992,0.996,0.999,1.001,1.002,1.003,1.003,1.003,1.002,1.002,1)}}@keyframes lgPop{0%{opacity:0;transform:translateY(14px) scale(.7)}30%{opacity:1}100%{opacity:1;transform:none}}html body .pop.lgpop{animation:lgPop .55s cubic-bezier(.2,1.35,.4,1) both;transform-origin:bottom left}html body .pop.lgpop button{opacity:0;animation:lgRow .35s ease-out both}html body .pop.lgpop button:nth-of-type(1){animation-delay:.04s}html body .pop.lgpop button:nth-of-type(2){animation-delay:.07s}html body .pop.lgpop button:nth-of-type(3){animation-delay:.10s}html body .pop.lgpop button:nth-of-type(4){animation-delay:.13s}html body .pop.lgpop button:nth-of-type(5){animation-delay:.16s}html body .pop.lgpop button:nth-of-type(6){animation-delay:.19s}@keyframes lgRow{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media(prefers-reduced-transparency:reduce){html.lgx body #sxbar,html.lgx body .pop.lgpop{-webkit-backdrop-filter:none;backdrop-filter:none}}@media(prefers-reduced-motion:reduce){html body #sxbar,html body #sxbar .sx-bi,html body #sxbar:before,html body .pop.lgpop,html body .pop.lgpop button{transition:none;animation:none}html body #sxbar .sx-bi.mv,html body #sxbar:has(.sx-bt:active) .sx-bi,html body #sxbar.sc{scale:1}html body .pop.lgpop button{opacity:1}}"; document.head.appendChild(q);
    var ua = navigator.userAgent || '', chro = /Chrome\//.test(ua) && !/Edg\/|OPR\//.test(ua) || /Edg\//.test(ua); var ios = /iPhone|iPad|iPod/.test(ua);
    if (chro && !ios) {
      var uri = 'data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='400' height='64' preserveAspectRatio='none'><defs><linearGradient id='h' x1='0' x2='1' y1='0' y2='0'><stop offset='0' stop-color='rgb(255,0,0)'/><stop offset='.12' stop-color='rgb(128,0,0)'/><stop offset='.88' stop-color='rgb(128,0,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient><linearGradient id='v' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='rgb(0,255,0)'/><stop offset='.3' stop-color='rgb(0,128,0)'/><stop offset='.7' stop-color='rgb(0,128,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient></defs><rect width='400' height='64' fill='black'/><rect width='400' height='64' fill='url(#h)'/><rect width='400' height='64' fill='url(#v)' style='mix-blend-mode:screen'/></svg>");
      var d = document.createElement('div'); d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      d.innerHTML = '<svg width="0" height="0"><filter id="sx-lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="' + uri + '" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="52" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
      document.body.appendChild(d); document.documentElement.classList.add('lgx');
    }
    var st = 0; window.addEventListener('scroll', function () { var b = document.getElementById('sxbar'); if (!b) return; b.classList.add('sc'); clearTimeout(st); st = setTimeout(function () { b.classList.remove('sc') }, 140) }, { passive: true, capture: true });
  })();

  /* ===== glass wheel picker (replaces native select popups) ===== */
  var IH = 44;
  function wheel(title, cols, onDone) {
    var old = document.getElementById('sx-sh'); if (old) old.remove(); var oldS = document.getElementById('sx-shs'); if (oldS) oldS.remove();
    var sc = document.createElement('div'); sc.id = 'sx-shs'; sc.className = 'sx-shs';
    var sh = document.createElement('div'); sh.id = 'sx-sh'; sh.className = 'sx-sh'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', title);
    sh.innerHTML = '<div class="sx-shg"></div><div class="sx-sht">' + esc(title) + '</div><div class="sx-whh">' + cols.map(function (c) { return '<span>' + esc(c.label) + '</span>' }).join('') + '</div><div class="sx-wh"><div class="sx-wb"></div>' +
      cols.map(function (c) { return '<div class="sx-wc" tabindex="0">' + c.items.map(function (it) { return '<div class="sx-wi" data-v="' + esc(it.v) + '">' + esc(it.t) + '</div>' }).join('') + '</div>' }).join('') + '</div><button type="button" class="sx-btn" id="sx-shd">Done</button>';
    document.body.appendChild(sc); document.body.appendChild(sh);
    var cs = Array.prototype.slice.call(sh.querySelectorAll('.sx-wc')), idx = cols.map(function (c) { return Math.max(0, c.sel) });
    function mark(k) { var its = cs[k].children; Array.prototype.forEach.call(its, function (e, i) { e.classList.toggle('on', i === idx[k]) }) }
    cs.forEach(function (col, k) {
      var tm = null; mark(k); col.scrollTop = idx[k] * IH;
      col.addEventListener('scroll', function () { var i = Math.max(0, Math.min(cols[k].items.length - 1, Math.round(col.scrollTop / IH))); if (i !== idx[k]) { idx[k] = i; mark(k) } });
      col.addEventListener('click', function (e) { var it = e.target.closest('.sx-wi'); if (!it) return; var i = Array.prototype.indexOf.call(col.children, it); idx[k] = i; mark(k); col.scrollTo({ top: i * IH, behavior: 'smooth' }) });
    });
    function close() { sh.classList.remove('on'); sc.classList.remove('on'); setTimeout(function () { sh.remove(); sc.remove() }, 380) }
    sc.onclick = close;
    $('#sx-shd', sh).onclick = function () { var vals = cols.map(function (c, k) { return c.items[idx[k]].v }); close(); onDone(vals) };
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.add('on'); sc.classList.add('on') }) });
  }
  function selCol(s, label, skipEmpty, def) {
    var items = [], sel = -1; Array.prototype.forEach.call(s.options, function (o) { if (skipEmpty && !o.value) return; items.push({ v: o.value, t: o.textContent }) });
    items.forEach(function (it, i) { if (it.v === s.value) sel = i }); if (sel < 0) { sel = 0; if (def != null) items.forEach(function (it, i) { if (it.v === String(def)) sel = i }) }
    return { label: label, items: items, sel: sel };
  }
  function setSel(s, v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })) }
  function openDobWheel() {
    var d = $('#sx-dd'), m = $('#sx-dm'), y = $('#sx-dy'); if (!d || !m || !y) return;
    wheel('Date of birth', [selCol(d, 'Day', true, 1), selCol(m, 'Month', true, 1), selCol(y, 'Year', true, new Date().getFullYear() - 20)], function (v) { setSel(d, v[0]); setSel(m, v[1]); setSel(y, v[2]) });
  }
  document.addEventListener('click', function (e) { var w = e.target.closest && e.target.closest('.sx-sel'); if (w && w.querySelector('#sx-dd,#sx-dm,#sx-dy')) { e.preventDefault(); openDobWheel() } }, true);
  document.addEventListener('mousedown', function (e) {
    var s = e.target; if (!s || s.tagName !== 'SELECT' || s.id === 'model' || /^sx-d[dmy]$/.test(s.id)) return;
    e.preventDefault(); s.blur && s.blur();
    wheel(s.getAttribute('aria-label') || 'Choose an option', [selCol(s, '', false)], function (v) { setSel(s, v[0]) });
  }, true);
  var v5 = 'html body .sx-sel select{pointer-events:none}html body .sx-sel{cursor:pointer}' +
    '.sx-shs{position:fixed;inset:0;z-index:9700;background:rgba(25,12,50,.3);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .3s}.sx-shs.on{opacity:1}' +
    '.sx-sh{position:fixed;left:0;right:0;bottom:0;z-index:9701;max-width:460px;margin:0 auto;box-sizing:border-box;border-radius:30px 30px 0 0;padding:8px 18px calc(env(safe-area-inset-bottom) + 16px);background:linear-gradient(160deg,rgba(243,233,255,.78),rgba(255,243,234,.78)),rgba(255,255,255,.1);-webkit-backdrop-filter:blur(26px) saturate(200%);backdrop-filter:blur(26px) saturate(200%);border:1px solid rgba(255,255,255,.75);border-bottom:0;box-shadow:inset 0 2px 1px -1px #fff,0 -14px 44px rgba(60,30,120,.28);transform:translateY(105%);transition:transform .42s cubic-bezier(.2,.9,.3,1);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--tx)}.sx-sh.on{transform:none}' +
    '.sx-shg{width:42px;height:5px;border-radius:3px;background:rgba(80,60,120,.25);margin:4px auto 10px}.sx-sht{text-align:center;font-size:17px;font-weight:800;letter-spacing:-.2px;margin:0 0 4px}.sx-whh{display:flex;gap:6px}.sx-whh span{flex:1;text-align:center;font-size:11.5px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:var(--mut)}' +
    '.sx-wh{display:flex;gap:6px;position:relative;height:220px;margin:6px 0 14px}.sx-wb{position:absolute;left:0;right:0;top:88px;height:44px;border-radius:14px;background:rgba(255,255,255,.6);box-shadow:inset 0 1.5px 1px #fff,0 2px 10px rgba(80,50,160,.12);pointer-events:none}' +
    '.sx-wc{position:relative;flex:1;overflow-y:auto;scroll-snap-type:y mandatory;padding:88px 0;box-sizing:border-box;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;-webkit-mask-image:linear-gradient(transparent,#000 28%,#000 72%,transparent);mask-image:linear-gradient(transparent,#000 28%,#000 72%,transparent)}.sx-wc::-webkit-scrollbar{display:none}' +
    '.sx-wi{height:44px;line-height:44px;text-align:center;scroll-snap-align:center;font-size:19px;font-weight:600;color:var(--mut);transition:color .15s,transform .15s;cursor:pointer;white-space:nowrap}.sx-wi.on{color:var(--tx);transform:scale(1.1);font-weight:800}' +
    'html body .sx-sh .sx-btn{margin:0;height:52px;border-radius:18px;font-size:17px;font-weight:700;background-image:linear-gradient(135deg,var(--ac),var(--ac));box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 10px 24px rgba(128,185,24,.35)}' +

    'html body #sx-mn{position:fixed;inset:0;z-index:9700}html body .sx-mscr{position:absolute;inset:0;background:rgba(30,20,50,.38);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}' +
    'html body .sx-msh{position:absolute;left:0;right:0;bottom:0;max-width:520px;margin:0 auto;padding:8px 14px calc(16px + env(safe-area-inset-bottom));border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(247,240,252,.94));-webkit-backdrop-filter:blur(22px) saturate(170%);backdrop-filter:blur(22px) saturate(170%);box-shadow:0 -10px 40px rgba(90,50,160,.18);animation:sxup .22s ease-out}' +
    '@keyframes sxup{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}' +
    'html body .sx-mt{font-size:17px;font-weight:800;text-align:center;padding:4px 0 8px;color:var(--tx)}' +
    'html body .sx-mi{display:flex;align-items:center;gap:14px;width:100%;height:52px;padding:0 10px;border-radius:16px;font-size:16px;color:var(--tx);text-align:left;background:transparent}html body .sx-mi:active{background:rgba(120,80,200,.10)}html body .sx-mi span{flex:1}html body .sx-mi em{font-style:normal;font-size:22px;color:var(--mut)}html body .sx-mi.sx-red{color:#e0245e;margin-top:4px;border-top:1px solid rgba(0,0,0,.06);border-radius:0 0 16px 16px}html body .sx-mi.sx-red em{display:none}' +
    'html body .sx-lt{font-size:19px;font-weight:800;text-align:center;padding:14px 8px 4px;color:var(--tx);word-break:break-word}html body .sx-ls{font-size:14px;text-align:center;color:var(--mut);padding:0 12px 14px}' +
    'html body .sx-lb{display:block;width:100%;height:50px;margin-top:8px;border-radius:16px;font-size:16px;font-weight:700;background:rgba(255,255,255,.8);color:var(--tx);box-shadow:inset 0 1px 0 #fff,0 1px 3px rgba(0,0,0,.08)}html body .sx-lb.sx-lbr{background:#e0245e;color:#fff}' +
    'html body .sx-hb{margin-left:auto}' +

    'html body #sx-mn.sx-fp{background:var(--s1);overflow:auto}html body .sx-fph{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 8px;position:sticky;top:0;background:var(--s1)}html body .sx-fph b{font-size:17px;font-weight:700;color:var(--tx)}html body .sx-fb{width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:transparent}' +
    'html body .sx-fl{padding:6px 8px calc(30px + env(safe-area-inset-bottom))}html body .sx-fl .sx-mi{height:56px;gap:16px;padding:0 12px;font-size:16px;border-radius:12px}html body .sx-fsep{height:1px;background:var(--s2);margin:10px 12px}html body .sx-fl .sx-mi.sx-red{border-top:0;margin-top:0}' +
    'html body #sx-panel .sx-btns{gap:8px;padding:0 14px}html body #sx-panel .sx-btns .sx-btn{flex:1;background:var(--s2)!important;background-image:none!important;color:var(--tx)!important;box-shadow:none!important;height:40px;border-radius:10px;font-size:14.5px;font-weight:700}html body #sx-panel #sx-addf{display:none}' +
    'html body #sx-menu.sx-x{background:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}html body .sx-hb+#sx-close{display:none}' +
    '@media (prefers-reduced-motion:reduce){.sx-sh,.sx-shs{transition:none}}';
  var vs5 = document.createElement('style'); vs5.id = 'sx-v5'; vs5.textContent = v5; document.head.appendChild(vs5);
  setTimeout(buildBar, 700);
})();
