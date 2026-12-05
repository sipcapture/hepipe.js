/*
*	HEPIPE-ESL 0.1
*	FreeSWITCH ESL to HEP/EEP Utility
*	Copyright 2016 QXIP BV (http://qxip.net)
*
* Edited by:
* Giacomo Vacca <giacomo.vacca@gmail.com>
* Federico Cabibbu <federico.cabiddu@gmail.com>
*/

var eslWaitTime = 60000;
var debug = false;

var Receptacle = require('receptacle');
var db = new Receptacle({ max: 1048576 });

var report_call_events = false;
var report_rtcp_events = false;
var report_qos_events = false;
var report_custom_events = false;
var lp = null;
var legs = new Receptacle({ max: 1048576 });
var log = true;

var hep_id;
var hep_pass;

var esl = require('modesl');

var ttl = { ttl: 86400000 };

module.exports = {
  connect: function (config, callback_preHep) {
    host = config.ESL_SERVER;
    port = config.ESL_PORT;
    pass = config.ESL_PASS;
    hep_id = config.HEP_ID;
    hep_pass = config.HEP_PASS;
    report_call_events = config.report_call_events;
    report_rtcp_events = config.report_rtcp_events;
    report_qos_events = config.report_qos_events;
    report_custom_events = config.report_custom_events;
    debug = config.debug;
    if (config.LP_URL) {
      lp = require('./lp-client.js');
      lp.init(config.LP_URL, debug);
    }
    eslConnect(host, port, pass, callback_preHep);
  }
};

var eslConnect = function (host, port, pass, callback_preHep) {
  if (debug) console.log("host: " + host + ", port: " + port + ", pass: " + pass);

  eslConn = new esl.Connection(host, port, pass)
    .on("error", function (error) {
      console.log('ESL Connection Error ' + JSON.stringify(error));
      setTimeout(function () { eslConnect(host, port, pass, callback_preHep); }, eslWaitTime);
    }).on("esl::end", function () {
      console.log('ESL Connection Ended');
      setTimeout(function () { eslConnect(host, port, pass, callback_preHep); }, eslWaitTime);
    }).on("esl::ready", function () {
      eslConn.events('json', 'ALL', function () {
        console.log('ESL ready - subscribed to receive events.');
      });
    }).on("esl::event::**", function (e, headers, body) {
      if (debug) console.log('Event: ' + e.getHeader('Event-Name'));
      if (debug) console.log('Unique-ID: ' + e.getHeader('Unique-ID'));

      if (db) {
        if (db.get(e.getHeader('Other-Leg-Unique-ID'))) {
          if (debug) console.log('FOUND B-LEG!', db.get(e.getHeader('Other-Leg-Unique-ID')).cid);
          var xcid = db.get(e.getHeader('Other-Leg-Unique-ID')).cid;
        } else if (db.get(e.getHeader('Unique-ID'))) {
          if (debug) console.log('FOUND!', db.get(e.getHeader('Unique-ID')).cid);
          var xcid = db.get(e.getHeader('Unique-ID')).cid;
        } else {
          if (debug) console.log('DEFAULT!', db.get(e.getHeader('variable_sip_call_id')));
          var xcid = e.getHeader('variable_sip_call_id');
        }
      } else { var xcid = e.getHeader('variable_sip_call_id'); }

      if (log) {
        var payload = e.getHeader('Event-Date-Local') + ': ';
        if (e.getHeader('Event-Name')) {
          if (e.getHeader('Event-Name') == 'CHANNEL_CREATE') {
            if (e.getHeader('Call-Direction') == 'inbound') {
              payload += 'RINGING; ';
              payload += e.getHeader('Call-Direction') + '; ';
              payload += e.getHeader('Caller-Caller-ID-Number') + '; ';
              payload += e.getHeader('Caller-Destination-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            } else {
              payload += 'RINGING; ';
              payload += e.getHeader('Call-Direction') + '; ';
              payload += e.getHeader('Caller-Callee-ID-Number') + '; ';
              payload += e.getHeader('Caller-Caller-ID-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            }

            db.set(e.getHeader('Unique-ID'), { cid: e.getHeader('variable_sip_call_id') }, ttl);
          } else if (e.getHeader('Event-Name') == 'CHANNEL_PROGRESS_MEDIA') {
            var key = e.getHeader('Unique-ID');
            var details = {
              cid: e.getHeader('variable_sip_call_id'),
              localMediaIp: e.getHeader('variable_local_media_ip'),
              remoteMediaIp: e.getHeader('variable_remote_media_ip'),
              localMediaPort: e.getHeader('variable_local_media_port'),
              remoteMediaPort: e.getHeader('variable_remote_media_port')
            };
            if (debug) console.log('CHANNEL_PROGRESS_MEDIA SETTING CACHE FOR ' + key + ' TO ' + JSON.stringify(details));
            db.set(key, details, ttl);
          } else if (e.getHeader('Event-Name') == 'CHANNEL_BRIDGE') {
            var key = e.getHeader('Unique-ID');
            var details = {
              cid: e.getHeader('variable_sip_call_id'),
              localMediaIp: e.getHeader('variable_local_media_ip'),
              remoteMediaIp: e.getHeader('variable_remote_media_ip'),
              localMediaPort: e.getHeader('variable_local_media_port'),
              remoteMediaPort: e.getHeader('variable_remote_media_port')
            };
            if (debug) console.log('CHANNEL_BRIDGE SETTING CACHE FOR ' + key + ' TO ' + JSON.stringify(details));
            db.set(key, details, ttl);
          } else if (e.getHeader('Event-Name') == 'CHANNEL_ANSWER') {
            if (e.getHeader('Call-Direction') == 'inbound') {
              payload += 'ANSWERED; ';
              payload += e.getHeader('Caller-Caller-ID-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            } else {
              payload += 'ANSWERED; ';
              payload += e.getHeader('Caller-Callee-ID-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            }

            var key = e.getHeader('Unique-ID');
            var details = {
              cid: e.getHeader('variable_sip_call_id'),
              localMediaIp: e.getHeader('variable_local_media_ip'),
              remoteMediaIp: e.getHeader('variable_remote_media_ip'),
              localMediaPort: e.getHeader('variable_local_media_port'),
              remoteMediaPort: e.getHeader('variable_remote_media_port')
            };
            if (debug) console.log('CHANNEL_ANSWER SETTING CACHE FOR ' + key + ' TO ' + JSON.stringify(details));
            db.set(key, details, ttl);
          } else if (e.getHeader('Event-Name') == 'CHANNEL_DESTROY') {
            if (e.getHeader('Call-Direction') == 'inbound') {
              payload += 'HANGUP; ';
              payload += e.getHeader('Caller-Caller-ID-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            } else {
              payload += 'HANGUP; ';
              payload += e.getHeader('Caller-Callee-ID-Number') + '; ';
              payload += e.getHeader('Unique-ID') + '; ';
            }

            db.delete(e.getHeader('Unique-ID'));
            if (debug) console.log('Session UUID ' + e.getHeader('Unique-ID') + ' has been removed!');
          } else if (e.getHeader('Event-Name') == 'CUSTOM') {
            if (e.getHeader('Event-Subclass') === 'sofia::register') {
              payload += 'REGISTER; ';
              payload += e.getHeader('from-user') + '; ';
              payload += e.getHeader('network-ip') + '; ';
            } else if (e.getHeader('Event-Subclass') === 'sofia::unregister') {
              payload += 'UNREGISTER; ';
              payload += e.getHeader('from-user') + '; ';
              payload += e.getHeader('network-ip') + '; ';
            }
          } else if (e.getHeader('Event-Name') == 'DTMF') {
            if (debug) console.log('DTMF EVENT', e);
            payload += e.getHeader('Event-Name') + ' DIGIT: ' + e.getHeader('DTMF-Digit') + ' DURATION: ' + e.getHeader('DTMF-Duration') + ' FROM:' + e.getHeader('variable_sip_from_user') + ' TO: ' + e.getHeader('variable_sip_req_user');
          } else {
            payload += e.getHeader('Event-Name') + '; ' + e.getHeader('Channel-Name') + ' (' + e.getHeader('Event-Calling-Function') + ')';
          }

          if (report_call_events) {
            var message = getCallMessage(e, xcid, payload, hep_id, hep_pass);
            var message = getCallMessage(e, xcid, JSON.stringify(e), hep_id, hep_pass);
            callback_preHep(message);
          }
        }
      }

      if (report_rtcp_events) {
        if (e.getHeader('Event-Name') == 'RECV_RTCP_MESSAGE' || e.getHeader('Event-Name') == 'SEND_RTCP_MESSAGE') {
          if (e.getHeader('Source0-SSRC') || e.getHeader('Source-SSRC')) {
            if (isCorruptRTCP(e)) {
              if (debug) console.log('Dropping corrupt RTCP Report', e.getHeader('Unique-ID'));
              return;
            }
            if (debug) console.log('Processing RTCP Report...', e);
            var message = getRTCPMessage(e, xcid, hep_id, hep_pass);
            callback_preHep(message);
            if (lp && e.getHeader('Event-Name') == 'RECV_RTCP_MESSAGE') trackRTCP(e);
          }
        }
      }

      if (lp && e.getHeader('Event-Name') == 'CHANNEL_HANGUP_COMPLETE') {
        lp.write(getLadderLines(e));
        legs.delete(e.getHeader('Unique-ID'));
      }

      if (report_qos_events) {
        if (e.getHeader('Event-Name') == 'CHANNEL_DESTROY') {
          if (e.getHeader('variable_rtp_use_codec_rate') && e.getHeader('variable_sip_call_id')) {
            var message = getQoSMessage(e, xcid, hep_id, hep_pass);
            callback_preHep(message);
          }
        }
      }

      if (report_custom_events) {
        if (e.getHeader('Event-Name') == 'CUSTOM') {
          if (e.getHeader('Unique-ID') && e.getHeader('variable_sip_call_id')) {
            var message = getCallMessage(e, xcid || e.getHeader('variable_sip_call_id'), hep_id, hep_pass);
            callback_preHep(message);
          }
        }
      }

    });
};

var getCachedCall = function (e) {
  var uniqueId = e.getHeader('Unique-ID');
  var call = uniqueId ? db.get(uniqueId) : null;
  if (!call && e.getHeader('Other-Leg-Unique-ID')) {
    call = db.get(e.getHeader('Other-Leg-Unique-ID'));
  }
  return call;
};

var getMediaEndpoints = function (e, call) {
  call = call || {};
  return {
    localMediaIp: call.localMediaIp || e.getHeader('variable_local_media_ip') || e.getHeader('variable_advertised_media_ip') || e.getHeader('FreeSWITCH-IPv4'),
    remoteMediaIp: call.remoteMediaIp || e.getHeader('variable_remote_media_ip') || e.getHeader('variable_remote_audio_ip_reported') || e.getHeader('variable_remote_media_ip_reported'),
    localMediaPort: call.localMediaPort || e.getHeader('variable_local_media_port'),
    remoteMediaPort: call.remoteMediaPort || e.getHeader('variable_remote_media_port') || e.getHeader('variable_remote_media_port_reported')
  };
};

var isCorruptRTCP = function (e) {
  var call = getCachedCall(e) || {};
  var recv = e.getHeader('Event-Name') == 'RECV_RTCP_MESSAGE';
  var rate = parseInt(e.getHeader('RTP-Rate')) || 8000;
  var jitter = parseInt(e.getHeader(recv ? 'Source0-Jitter' : 'Source-Jitter')) || 0;
  if (jitter / rate > 10) return true;
  var ntp = parseInt(e.getHeader('NTP-Most-Significant-Word')) || 0;
  var lastNtp = recv ? call.recvNtp : call.sendNtp;
  return !!(ntp && lastNtp && Math.abs(ntp - lastNtp) > 86400);
};

var getRTCPMessage = function (e, xcid, hep_id, hep_pass) {
  var call = getCachedCall(e);
  var media = getMediaEndpoints(e, call);
  var packets = 0;
  var octets = 0;
  var packetsLost = 0;

  // If call not found in cache, create empty object
  if (!call) {
    call = {
      cid: xcid || e.getHeader('variable_sip_call_id')
    };
  }

  if (e.getHeader('Event-Name') == 'RECV_RTCP_MESSAGE') {
    if (!call.recvSSRC) {
      call.recvSSRC = e.getHeader('Source0-SSRC');
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.recvPackets) {
      call.recvPackets = 0;
    }
    if (e.getHeader('Sender-Packet-Count')) {
      packets = parseInt(e.getHeader('Sender-Packet-Count'))  - call.recvPackets;
      call.recvPackets = parseInt(e.getHeader('Sender-Packet-Count')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.recvOctets) {
      call.recvOctets = 0;
    }
    if (e.getHeader('Octect-Packet-Count')) {
      octets = parseInt(e.getHeader('Octect-Packet-Count'))  - call.recvOctets;
      call.recvOctets = parseInt(e.getHeader('Octect-Packet-Count')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.recvPacketsLost) {
      call.recvPacketsLost = 0;
    }
    if (e.getHeader('Source0-Lost')) {
      packetsLost = parseInt(e.getHeader('Source0-Lost'))  - call.recvPacketsLost;
      call.recvPacketsLost = parseInt(e.getHeader('Source0-Lost')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (e.getHeader('NTP-Most-Significant-Word')) {
      call.recvNtp = parseInt(e.getHeader('NTP-Most-Significant-Word'));
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    var ssrc = call.recvSSRC;
    var srcIp = media.localMediaIp ? media.localMediaIp : '127.0.0.1';
    var srcPort = media.localMediaPort ? parseInt(media.localMediaPort, 10) : 0;
    var dstIp = media.remoteMediaIp ? media.remoteMediaIp : '127.0.0.1';
    var dstPort = media.remoteMediaPort ? parseInt(media.remoteMediaPort, 10) : 0;
    var fractionLost = parseInt(e.getHeader('Source0-Fraction'));
    var packetsLost = packetsLost;
    var highestSeqNo = parseInt(e.getHeader('Source0-Highest-Sequence-Number-Received'));
    var lsr = parseInt(e.getHeader('Source0-LSR'));
    var iaJitter = parseFloat(e.getHeader('Source0-Jitter'));
    var dlsr = parseInt(e.getHeader('Source0-DLSR'));
    var msjitter = parseFloat(e.getHeader('Source0-Jitter')) / parseInt(e.getHeader('RTP-Rate')); // convert rtp jitter units into seconds
    msjitter = msjitter * 1000; // convert seconds to milliseconds
  }

  if (e.getHeader('Event-Name') == 'SEND_RTCP_MESSAGE') {
    if (!call.sendSSRC) {
      call.sendSSRC = e.getHeader('SSRC');
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.sendPackets) {
      call.sendPackets = 0;
    }
    if (e.getHeader('Sender-Packet-Count')) {
      packets = parseInt(e.getHeader('Sender-Packet-Count'))  - call.sendPackets;
      call.sendPackets = parseInt(e.getHeader('Sender-Packet-Count')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.sendOctets) {
      call.sendOctets = 0;
    }
    if (e.getHeader('Octect-Packet-Count')) {
      octets = parseInt(e.getHeader('Octect-Packet-Count'))  - call.sendOctets;
      call.sendOctets = parseInt(e.getHeader('Octect-Packet-Count')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (!call.sendPacketsLost) {
      call.sendPacketsLost = 0;
    }
    if (e.getHeader('Source-Lost')) {
      packetsLost = parseInt(e.getHeader('Source-Lost')) - call.sendPacketsLost;
      call.sendPacketsLost = parseInt(e.getHeader('Source-Lost')) ;
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    if (e.getHeader('NTP-Most-Significant-Word')) {
      call.sendNtp = parseInt(e.getHeader('NTP-Most-Significant-Word'));
      db.set(e.getHeader('Unique-ID'),call,ttl);
    }
    var ssrc = call.sendSSRC;
    var srcIp = media.remoteMediaIp ? media.remoteMediaIp : '127.0.0.1';
    var srcPort = media.remoteMediaPort ? parseInt(media.remoteMediaPort, 10) : 0;
    var dstIp = media.localMediaIp ? media.localMediaIp : '127.0.0.1';
    var dstPort = media.localMediaPort ? parseInt(media.localMediaPort, 10) : 0;
    var fractionLost = parseInt(e.getHeader('Source-Fraction'));
    var packetsLost = packetsLost;
    var highestSeqNo = parseInt(e.getHeader('Source-Highest-Sequence-Number-Received'));
    var lsr = parseInt(e.getHeader('Source-LSR'));
    var iaJitter = parseFloat(e.getHeader('Source-Jitter'));
    var dlsr = parseInt(e.getHeader('Source-DLSR'));
  }

  var message = {
    rcinfo: {
      type: 'HEP',
      version: 3,
      payload_type: 'JSON',
      captureId: hep_id,
      capturePass: hep_pass,
      ip_family: 2,
      protocol: 17,
      proto_type: 5,
      srcIp: srcIp,
      dstIp: dstIp,
      srcPort: srcPort,
      dstPort: dstPort,
      correlation_id: xcid ? xcid : ''
    },
    payload: JSON.stringify({
      "type": 200,
      "ssrc": ssrc,
      "report_count": parseInt(e.getHeader('Event-Sequence')),
      "report_blocks": [{
        "source_ssrc": ssrc,
        "fraction_lost": fractionLost,
        "packets_lost": packetsLost,
        "highest_seq_no": highestSeqNo,
        "lsr": lsr,
        "ia_jitter": iaJitter,
        "dlsr": dlsr,
	"ms_jitter": msjitter
      }],
      "sender_information": {
        "packets": packets,
        "ntp_timestamp_sec": parseInt(e.getHeader('NTP-Most-Significant-Word')),
        "ntp_timestamp_usec": parseInt(e.getHeader('NTP-Least-Significant-Word')),
        "rtp_timestamp": parseInt(e.getHeader('RTP-Timestamp')),
        "octets": octets
      }
    })
  };

  return message;
};

var getQoSMessage = function (e, xcid, hep_id, hep_pass) {
  var message = {
    rcinfo: {
      type: 'HEP',
      version: 3,
      payload_type: 'JSON',
      captureId: hep_id,
      capturePass: hep_pass,
      ip_family: 2,
      protocol: 17,
      proto_type: 34,
      mos: parseFloat(e.getHeader('variable_rtp_audio_in_mos')),
      srcIp: e.getHeader('variable_local_media_ip') ? e.getHeader('variable_local_media_ip') : '127.0.0.1',
      dstIp: e.getHeader('variable_remote_media_ip') ? e.getHeader('variable_remote_media_ip') : '127.0.0.1',
      srcPort: parseInt(e.getHeader('variable_local_media_port')) ? parseInt(e.getHeader('variable_local_media_port')) : 0,
      dstPort: parseInt(e.getHeader('variable_remote_media_port')) ? parseInt(e.getHeader('variable_remote_media_port')) : 0,
      correlation_id: xcid ? xcid : ''
    },
    payload: JSON.stringify({
      "CORRELATION_ID": xcid ? xcid : e.getHeader('variable_sip_call_id'),
      "RTP_SIP_CALL_ID": xcid ? xcid : e.getHeader('variable_sip_call_id'),
      "JITTER": (parseInt(e.getHeader('variable_rtp_audio_in_jitter_min_variance')) + parseInt(e.getHeader('variable_rtp_audio_in_jitter_max_variance'))) / 2,
      "REPORT_TS": parseInt(e.getHeader('Event-Date-Timestamp')),
      "TL_BYTE": parseInt(e.getHeader('variable_rtp_audio_in_media_bytes')) + parseInt(e.getHeader('variable_rtp_audio_out_media_bytes')),
      "TOTAL_PK": parseInt(e.getHeader('variable_rtp_audio_in_packet_count')) + parseInt(e.getHeader('variable_rtp_audio_out_packet_count')),
      "PACKET_LOSS": parseInt(e.getHeader('variable_rtp_audio_in_skip_packet_count')) + parseInt(e.getHeader('variable_rtp_audio_out_skip_packet_count')),
      "MAX_JITTER": parseFloat(e.getHeader('variable_rtp_audio_in_jitter_max_variance')),
      "MIN_JITTER": parseFloat(e.getHeader('variable_rtp_audio_in_jitter_min_variance')),
      "DELTA": parseFloat(e.getHeader('variable_rtp_audio_in_mean_interval')),
      "MOS": parseFloat(e.getHeader('variable_rtp_audio_in_mos')),
      "SRC_IP": e.getHeader('variable_advertised_media_ip'),
      "SRC_PORT": parseInt(e.getHeader('variable_local_media_port')),
      "DST_IP": e.getHeader('variable_remote_media_ip'),
      "DST_PORT": parseInt(e.getHeader('variable_remote_media_port')),
      "CODEC_PT": parseInt(e.getHeader('variable_rtp_audio_recv_pt')),
      "PTIME": parseInt(e.getHeader('variable_rtp_use_codec_ptime')),
      "CLOCK": parseInt(e.getHeader('variable_rtp_use_codec_rate')),
      "CODEC_NAME": e.getHeader('variable_rtp_use_codec_name'),
      "TYPE": e.getHeader('Event-Name')
    })
  };
  return message;
};

var getCallMessage = function (e, xcid, payload, hep_id, hep_pass) {
  var message = {
    rcinfo: {
      type: 'HEP',
      version: 3,
      payload_type: 'JSON',
      captureId: hep_id,
      capturePass: hep_pass,
      ip_family: 2,
      protocol: 17,
      proto_type: 100,
      srcIp: e.getHeader('FreeSWITCH-IPv4'),
      dstIp: e.getHeader('FreeSWITCH-IPv4'),
      srcPort: 0,
      dstPort: 0,
      correlation_id: xcid ? xcid : e.getHeader('variable_sip_call_id')
    },
    payload: payload
  };

  return message;
};

var trackRTCP = function (e) {
  var id = e.getHeader('Unique-ID');
  var leg = legs.get(id) || { ssrcChanges: 0 };
  var at = parseInt(e.getHeader('Event-Date-Timestamp')) / 1e6;
  var sent = parseInt(e.getHeader('Sender-Packet-Count')) || 0;
  var ssrc = e.getHeader('SSRC');
  if (sent > 0) {
    if (leg.ssrc && leg.ssrc != ssrc) {
      leg.ssrcChanges++;
      leg.prev = null;
    } else {
      leg.prev = leg.last;
    }
    leg.ssrc = ssrc;
    leg.last = { sent: sent, at: at };
  }
  var lost = parseInt(e.getHeader('Source0-Lost')) || 0;
  leg.lost = lost > 0 && lost < 8388608 ? lost : 0;
  leg.jitter = (parseInt(e.getHeader('Source0-Jitter')) || 0) / (parseInt(e.getHeader('RTP-Rate')) || 8000) * 1000;
  leg.hasBlock = true;
  var rtt = parseFloat(e.getHeader('Rtt0-Avg'));
  if (rtt > 0 && rtt < 10) leg.rtt = rtt * 1000;
  legs.set(id, leg, ttl);
};

var farEndSent = function (leg, at) {
  if (!leg.last) return null;
  var est = leg.last.sent;
  if (leg.prev && leg.last.sent > leg.prev.sent && leg.last.at > leg.prev.at) {
    var rate = (leg.last.sent - leg.prev.sent) / (leg.last.at - leg.prev.at);
    est += rate * Math.min(Math.max(at - leg.last.at, 0), 10);
  }
  return Math.round(est);
};

var eModelMOS = function (jitter, loss, rtt) {
  var lat = (rtt > 0 ? rtt : 10) + jitter * 2 + 10;
  var r = lat < 160 ? 93.2 - lat / 40 : 93.2 - (lat - 120) / 10;
  r = Math.max(0, Math.min(100, r - loss * 2.5));
  return round(Math.min(4.7, 1 + 0.035 * r + 0.000007 * r * (r - 60) * (100 - r)));
};

var round = function (n) {
  return Math.round(n * 100) / 100;
};

var pct = function (part, whole) {
  return whole > 0 && part > 0 ? round(part / whole * 100) : 0;
};

var getStreams = function (e, leg) {
  var v = function (name) { return e.getHeader('variable_' + name); };
  var num = function (name) { return parseInt(v(name)) || 0; };
  var rtt = leg.rtt ? Math.round(leg.rtt) : 0;
  var judge = num('billsec') >= 2 && (v('rtp_audio_in_packet_count') != null || v('rtp_audio_out_packet_count') != null);
  var base = { codec: v('rtp_use_codec_name') || '', srtp: v('rtp_has_crypto') || '', rtt_ms: rtt };

  var inPk = num('rtp_audio_in_packet_count');
  var stop = parseInt(e.getHeader('Event-Date-Timestamp')) / 1e6;
  var sent = farEndSent(leg, stop - rtt / 2000);
  var expected = sent == null ? inPk : Math.max(sent, inPk);
  var inbound = Object.assign({ direction: 'inbound', packets: inPk, expected: expected, loss: pct(expected - inPk, expected), loss_known: sent != null, jitter_ms: 0 }, base);
  if (leg.ssrcChanges) inbound.ssrc_changes = leg.ssrcChanges;

  var outPk = num('rtp_audio_out_packet_count');
  var outbound = Object.assign({ direction: 'outbound', packets: outPk, expected: outPk, loss: leg.hasBlock ? pct(leg.lost, outPk) : 0, loss_known: !!leg.hasBlock, jitter_ms: round(leg.jitter || 0) }, base);

  [inbound, outbound].forEach(function (s) {
    s.no_audio = judge && s.packets == 0;
    s.mos = s.no_audio ? 1 : eModelMOS(s.jitter_ms, s.loss, rtt);
  });
  return [inbound, outbound];
};

var getLadderLabel = function (s) {
  var t = 'RTP' + (s.codec ? ' ' + s.codec : '');
  if (s.no_audio) return t + ' · NO AUDIO';
  t += ' · ' + s.packets + ' pkts · loss ' + (s.loss_known ? s.loss.toFixed(2) + '%' : 'n/a');
  if (s.jitter_ms > 0) t += ' · jit ' + s.jitter_ms.toFixed(1) + 'ms';
  t += ' · MOS ' + s.mos.toFixed(2);
  if (s.rtt_ms > 0) t += ' · RTT ' + s.rtt_ms + 'ms';
  return t;
};

var getLadderPayload = function (s) {
  return [
    (s.no_audio ? 'NO-AUDIO ' : 'RTP ') + s.codec,
    'MOS ' + s.mos.toFixed(2),
    'loss ' + (s.loss_known ? s.loss.toFixed(2) + '%' : 'n/a'),
    'jitter ' + (s.jitter_ms > 0 ? s.jitter_ms.toFixed(2) + 'ms' : 'n/a'),
    'RTT ' + (s.rtt_ms > 0 ? s.rtt_ms + 'ms' : 'n/a'),
    'pkts ' + s.packets + '/' + s.expected,
    'SRTP ' + (s.srtp || 'none')
  ].join(' | ');
};

var getLadderLines = function (e) {
  var answered = e.getHeader('variable_answer_uepoch');
  var cid = e.getHeader('variable_sip_call_id');
  if (!(parseInt(answered) > 0) || !cid) return [];
  var ended = parseInt(e.getHeader('variable_end_uepoch')) > 0 ? e.getHeader('variable_end_uepoch') : e.getHeader('Event-Date-Timestamp');
  var media = getMediaEndpoints(e, getCachedCall(e));
  var streams = getStreams(e, legs.get(e.getHeader('Unique-ID')) || {});
  var ends = [
    [media.remoteMediaIp, media.remoteMediaPort, media.localMediaIp, media.localMediaPort],
    [media.localMediaIp, media.localMediaPort, media.remoteMediaIp, media.remoteMediaPort]
  ];
  return streams.map(function (s, i) {
    var fields = [
      'session_id=' + lp.escape(cid),
      'cid=' + lp.escape(cid),
      'caller=' + lp.escape(e.getHeader('Caller-Caller-ID-Number')),
      'callee=' + lp.escape(e.getHeader('Caller-Destination-Number')),
      'src_ip=' + lp.escape(ends[i][0]),
      'src_port=' + (parseInt(ends[i][1]) || 0) + 'i',
      'dst_ip=' + lp.escape(ends[i][2]),
      'dst_port=' + (parseInt(ends[i][3]) || 0) + 'i',
      'method=' + lp.escape(getLadderLabel(s)),
      'protocol=17i',
      'node_id=' + lp.escape(hep_id),
      'payload=' + lp.escape(getLadderPayload(s)),
      'data_extra=' + lp.escape(JSON.stringify(Object.assign({ proto_type: 35 }, s)))
    ];
    return 'hep_proto_1_call ' + fields.join(',') + ' ' + (BigInt(ended) * 1000n + BigInt(i + 1) * 1000000n).toString();
  });
};
