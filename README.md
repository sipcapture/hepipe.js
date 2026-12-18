<img src="https://i.imgur.com/scqdu3p.png" width="400">

# HEPipe.js
##### HEP Enabled data harvester

<img src="http://i.imgur.com/74Gswvq.gif" />


HEPipe.js can work several types of feeds:
- Log based events
- Freeswitch ESL events
- Meetecho Janus events

Each module features its own programming used to match and encapsulate extracted data using the desired HEP payload (e.g. JSON vs SIP) and send it to an [HOMER](https://github.com/sipcapture/homer) instance.

These are configured by setting the related sections in `config.js` (see `examples/` for managing log events, ESL events (log, RTCP, QoS) and Janus events (SIP, other events)).

## Installation and Run

Prepare with:

`sudo npm install`

Fill config.js as needed (please see `examples/`)

### HEP_ID and HEP_PASS

These must match a **capture agent** defined in Homer (Settings → Agents): `HEP_ID` is the agent ID Homer expects on incoming HEP packets, and `HEP_PASS` is that agent's password. They are not configured inside FreeSWITCH. If packets reach Homer but nothing appears in the UI, verify the agent ID/password pair and that the search time range includes the event timestamps.

Requires **Node.js 14+** (see `package.json` `engines`).

Run with:

`sudo node hepipe.js`

## Dockerisation

You can also run hepipe.js inside a Docker container.

config.js can be made available via a read-only Volume.

Ensure that the container can access the monitored log (e.g. via a Volume), and can connect to FS ESL or Janus Events API as needed.

## ESL client

### Events

| ESL Event  | Hep Mode | HEP Type  |
|:--|:--|:--|
| CHANNEL_CREATE | LOG | 100 |
| CHANNEL_ANSWER | LOG | 100 |
| CHANNEL_DESTROY | LOG | 100 | 
| CUSTOM | LOG | 100 | 
| RECV_RTCP_MESSAGE | RTCP | 5 | 
| CHANNEL_DESTROY | CUSTOM QoS | 99 |

### Call Flow RTP streams (optional)

Set `LP_URL` in `esl_config` to a HOMER Line Protocol write endpoint (e.g. `http://homer:8086/write?precision=ns`, with `allow_hep_sip_call` enabled; `precision=ns` is added if missing) to draw each answered leg's two RTP streams as arrows in HOMER's Call Flow, written on `CHANNEL_HANGUP_COMPLETE` and timestamped at call end:

- inbound: packets received vs. packets the far end reported sending (RTCP sender reports), loss and MOS
- outbound: packets sent, loss and jitter reported by the far end (RTCP receiver blocks), MOS
- `NO AUDIO` when an answered leg sent or received no RTP

Rows use `protocol=17` (UDP) and `data_extra.proto_type=35` (RTP), so Call Flow keeps the `method` text as the arrow label. Inbound jitter is not measured (reported as 0), so inbound MOS ignores jitter.

Requires `report_rtcp_events: true` for loss, jitter and RTT.

### Correlation Headers

```Other-Leg-Unique-ID``` -> ```Unique-ID``` -> ```variable_sip_call_id```

## Janus client

### Events

| Janus Event | Janus Type | HEP Mode | HEP Type  |
|:--|:--|:--|:--|
| SIP | 64 | SIP | 1 |
| CORE | 1 | LOG | 100 |
| SESSION | 2 | LOG | 100 |
| MEDIA | 32 | LOG | 100 |
| ICE | 16 | LOG | 100 |
| JSEP/SDP | 8 | LOG | 100 |

### Correlation Headers

```session_id``` -> ```handle_id``` -> ```data.call_id```
