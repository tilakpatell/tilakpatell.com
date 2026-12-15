// Vader and Admiral Piett’s lines in the galaxy's wars' battles (battleLines.js
// says how they're picked, by the side you swore to's stance, the war and the
// place, and how their blanks are filled). The dark side's are theirs by
// nature; the light side's are what Vader makes of flying for the other
// fleet, which he does as he does everything, for a purpose of his own. A
// handful are the lines the war's commanders already have for the two of
// them (warCastData.js), word for word, so their recordings play.

export default {
  battle: {
    ask: {
      any: [
        ["piett", "A battle, my lord, and we are sworn to neither fleet. Whose is this ship to be?"],
        ["vader", "Choose, on the holotable or the panel. Quickly."]
      ]
    },
    front: {
      light: [
        ["piett", "The fleets are engaged over {place}, my lord. We fly for {us} today."],
        ["vader", "It serves my purpose. Engage {them}."]
      ],
      dark: [
        ["piett", "Battle over {place}, my lord. The line is formed and waiting on us."],
        ["vader", "Then we will not keep {them} waiting."]
      ],
      hutt: [
        ["piett", "Hutt gunships, my lord. Their boarding parties take no prisoners worth the name."],
        ["vader", "The Hutts have been tolerated too long. End it."]
      ]
    },
    join: {
      light: [
        ["vader", "This ship flies with {us}. For now."],
        ["piett", "Signalling their flagship, my lord. They sound alarmed."]
      ],
      dark: [
        ["piett", "Taking our place in the line with {us}, my lord."],
        ["vader", "Take the centre. The centre is mine."]
      ]
    },
    gens: {
      light: [
        ["piett", "A flagship has lost its shield generators, my lord. Its hull is bare."],
        ["vader", "If it is theirs, the bridge. If it is ours, cover it."]
      ],
      dark: [
        ["piett", "The shields are down. Intensify the forward batteries; I want this finished before Lord Vader asks."],
        ["vader", "I am asking now, Admiral."]
      ]
    },
    bridge: {
      light: [
        ["vader", "The bridge is gone. Its commander has failed, and paid for it. See that you do not."]
      ],
      dark: [
        ["piett", "There goes the bridge. I have always thought it a dreadfully exposed place to stand."]
      ]
    },
    reactor: {
      light: [
        ["vader", "The reactor will not hold. Withdraw. You are of more use to me alive, for now."]
      ],
      dark: [
        ["piett", "Reactor breach. All craft, withdraw from that hull at once. That is an order, and a kindness."]
      ]
    },
    won: {
      light: [
        ["piett", "The day is ours, my lord, and {place} with it."],
        ["vader", "They will be grateful. Gratitude is a leash."]
      ],
      dark: [
        ["piett", "Excellent. I shall inform Lord Vader personally; it is so rarely a pleasure."],
        ["vader", "You have informed me, Admiral."]
      ],
      hutt: [
        ["piett", "The Hutts are driven off {place}, my lord."],
        ["vader", "They will remember who did it. Good."]
      ]
    },
    lost: {
      light: [
        ["piett", "We are beaten, my lord. The field goes to {them}."],
        ["vader", "A setback. It will be the last."]
      ],
      dark: [
        ["vader", "You have failed me. Withdraw, and do not make me regret sparing you."],
        ["piett", "Withdrawing, my lord. With great feeling."]
      ],
      hutt: [
        ["piett", "The Hutts keep {place}, my lord."],
        ["vader", "Not for long."]
      ]
    },
    turncoat: {
      light: [
        ["piett", "We fly for {us} now, my lord? I shall have the signal books changed."],
        ["vader", "I was failed by {them}. They will learn what that costs."]
      ],
      dark: [
        ["vader", "This ship is sworn to {us} again. The other matter is not to be spoken of."],
        ["piett", "What other matter, my lord?"]
      ]
    },
    ace: {
      light: [
        ["piett", "Their ace is destroyed, my lord."],
        ["vader", "He was skilled. It was not enough."]
      ],
      dark: [
        ["piett", "Their best pilot is gone, my lord. The rest are wavering."],
        ["vader", "Impressive. Most impressive."]
      ]
    },
    escort: {
      light: [
        ["piett", "Fighters from {us}, forming on our flanks, my lord. I shall try not to stare."],
        ["vader", "They are useful. Leave them be."]
      ],
      dark: [
        ["piett", "A squadron from {us} on our flanks, my lord."],
        ["vader", "They will hold formation, or answer to me."]
      ]
    },
    deserter: {
      light: [
        ["piett", "This is space held by {them}, my lord. They know this ship, and who left them."],
        ["vader", "Let them come and say so."]
      ],
      dark: [
        ["piett", "We are in space held by {them}, my lord, and they have not forgotten us."],
        ["vader", "Nor I them."]
      ]
    },
    intercept: {
      light: [
        ["piett", "Intercepted, my lord. That one will not get through."]
      ],
      dark: [
        ["piett", "Target intercepted, my lord. It did not reach the line."],
        ["vader", "See that none do."]
      ]
    },
    runners: {
      light: [
        ["piett", "Blockade runners breaking through, my lord."],
        ["vader", "Cover ours. Destroy theirs."]
      ],
      dark: [
        ["piett", "Runners, my lord, making their break through the line."],
        ["vader", "I want them stopped. Not followed. Stopped."]
      ]
    },
    gate: {
      light: [
        ["piett", "The shield is down, my lord. The way to {place} lies open."],
        ["vader", "Then whoever holds it holds nothing."]
      ],
      dark: [
        ["piett", "The planetary shield has fallen, my lord."],
        ["vader", "There is nothing between {place} and my guns. Proceed."]
      ]
    },
    interdictor: {
      light: [
        ["piett", "An Interdictor, my lord. Its gravity wells have every ship pinned, ours among them."],
        ["vader", "No one is leaving. Good."]
      ],
      dark: [
        ["piett", "Our Interdictor has the field, my lord. No one can jump."],
        ["vader", "No one was going to."]
      ]
    },
    blockade: {
      light: [
        ["piett", "Someone is running a blockade, my lord."],
        ["vader", "I have stopped a great many of those. I know how they are run."]
      ],
      dark: [
        ["piett", "A blockade, my lord, and someone foolish enough to run it."],
        ["vader", "Close the gap."]
      ]
    }
  },
  battleWar: {
    clone: {
      front: {
        light: [
          ["vader", "The Republic. I flew for it once, in another life."],
          ["piett", "It suits you, my lord. If I may say so."]
        ],
        dark: [
          ["piett", "We fly with the droid armies, my lord. I find them poor conversation."],
          ["vader", "They obey. It is more than most."]
        ]
      },
      won: {
        light: [
          ["vader", "A victory for the Republic. It will not save it."]
        ],
        dark: [
          ["piett", "The Separatists have the day, my lord. The droids are saying roger, roger. At length."]
        ]
      }
    },
    gcw: {
      front: {
        light: [
          ["piett", "My lord, we are flying for the Rebellion. I wish it noted that I asked no questions."],
          ["vader", "Noted."]
        ],
        dark: [
          ["vader", "Engage them. I have no patience for delays, and less for those who cause them."],
          ["piett", "All squadrons, engage. Lord Vader expects results, and I expect to go on breathing."]
        ]
      },
      won: {
        light: [
          ["piett", "The Rebellion has won, my lord. They are cheering us. It is most unsettling."],
          ["vader", "Let them cheer."]
        ],
        dark: [
          ["piett", "The Empire holds the field, my lord."],
          ["vader", "As it was always going to."]
        ]
      }
    },
    remnant: {
      front: {
        light: [
          ["piett", "Flying for the New Republic, my lord, against what is left of our own fleet."],
          ["vader", "What is left of it deserves no loyalty."]
        ],
        dark: [
          ["piett", "The Remnant, my lord. Fewer ships than we had, and prouder."],
          ["vader", "Pride is not a fleet. We will make them one."]
        ]
      },
      won: {
        light: [
          ["vader", "The New Republic wins. It is weak, and it will need me again."]
        ],
        dark: [
          ["piett", "The Remnant has won, my lord. The Empire is not finished."],
          ["vader", "It never was."]
        ]
      }
    }
  },
  battleAt: {
    endor: {
      war: "gcw",
      front: {
        light: [
          ["piett", "Endor, my lord. We are attacking the Emperor’s own battle station."],
          ["vader", "I know what is aboard it. Proceed."]
        ],
        dark: [
          ["piett", "The Rebel fleet is committed at Endor, my lord, as the Emperor foresaw."],
          ["vader", "Then spring his trap."]
        ]
      },
      won: {
        light: [
          ["vader", "The station is gone, and the Emperor with it. It is finished."]
        ],
        dark: [
          ["piett", "The Rebellion is broken at Endor, my lord."],
          ["vader", "The Emperor will be pleased. That is not the same as safe."]
        ]
      }
    },
    hoth: {
      war: "gcw",
      front: {
        light: [
          ["piett", "Hoth, my lord. We are covering the Rebel transports. I never thought to say it."],
          ["vader", "Nor I to order it."]
        ],
        dark: [
          ["piett", "We have found them, my lord. The Rebel base on Hoth."],
          ["vader", "Prepare the fleet. No ship is to leave this system."]
        ]
      },
      won: {
        light: [
          ["piett", "The transports are away, my lord. Every one we covered."]
        ],
        dark: [
          ["vader", "Hoth is ours. Now find me the ones who escaped."]
        ]
      }
    },
    scarif: {
      war: "gcw",
      front: {
        light: [
          ["piett", "Scarif, my lord. They are after the station’s plans, and we are helping them."],
          ["vader", "Plans can be taken back."]
        ],
        dark: [
          ["piett", "Rebel ships over Scarif, my lord, at the shield gate."],
          ["vader", "They have come for the plans. They will not leave with them."]
        ]
      },
      won: {
        light: [
          ["vader", "The plans are in Rebel hands. Remember that I allowed it."]
        ],
        dark: [
          ["piett", "Scarif holds, my lord. Nothing was transmitted."],
          ["vader", "Be certain."]
        ]
      }
    },
    yavin: {
      war: "gcw",
      front: {
        light: [
          ["piett", "Yavin, my lord. We fly against the Death Star."],
          ["vader", "A machine. I never trusted it."]
        ],
        dark: [
          ["vader", "The Rebel base is on the fourth moon. Hold them off the station."],
          ["piett", "Fighters only, my lord. Small ones. They seem very determined."]
        ]
      },
      won: {
        light: [
          ["piett", "The Death Star is destroyed, my lord."],
          ["vader", "So much for the ultimate weapon."]
        ],
        dark: [
          ["piett", "Yavin is ours, my lord. The station stands."],
          ["vader", "And the Rebellion does not."]
        ]
      }
    },
    bespin: {
      war: "gcw",
      front: {
        light: [
          ["piett", "Cloud City, my lord. We are covering the Rebels as they leave it."],
          ["vader", "Skywalker is among them. No one fires on his ship."]
        ],
        dark: [
          ["piett", "Cloud City, my lord. The administrator has been most cooperative."],
          ["vader", "He will go on being so."]
        ]
      },
      won: {
        light: [
          ["vader", "They are away from Bespin. He lives. That is enough."]
        ],
        dark: [
          ["piett", "Bespin is secured, my lord."],
          ["vader", "Bring my shuttle. I have a meeting to keep."]
        ]
      }
    },
    coruscant: {
      war: "clone",
      front: {
        light: [
          ["vader", "Coruscant. I have fought over this world before, and won."]
        ],
        dark: [
          ["piett", "The Separatist fleet is over the capital, my lord, and we are in it."],
          ["vader", "The Chancellor is aboard their flagship. This is his design."]
        ]
      },
      won: {
        light: [
          ["piett", "The capital is held, my lord. The Republic stands."],
          ["vader", "For a little longer."]
        ],
        dark: [
          ["piett", "Coruscant has fallen to the Separatists, my lord."],
          ["vader", "It fell long before today."]
        ]
      }
    },
    naboo: {
      war: "clone",
      front: {
        light: [
          ["vader", "Naboo. No harm comes to this world. That is not a request."]
        ],
        dark: [
          ["piett", "Naboo, my lord. We attack with the Separatists."],
          ["vader", "Spare the lake country. Ask me nothing."]
        ]
      },
      won: {
        light: [
          ["piett", "Naboo is safe, my lord."],
          ["vader", "Good."]
        ],
        dark: [
          ["piett", "Naboo is taken, my lord."],
          ["vader", "Withdraw the droids from the palace. Now."]
        ]
      }
    },
    lothal: {
      war: "remnant",
      front: {
        light: [
          ["piett", "Lothal, my lord, against Grand Admiral Thrawn."],
          ["vader", "He studies his enemies. He has not studied me."]
        ],
        dark: [
          ["piett", "Lothal, my lord. Grand Admiral Thrawn commands the line."],
          ["vader", "He is capable. See that we are more so."]
        ]
      },
      won: {
        light: [
          ["vader", "Thrawn is beaten at Lothal. He will call it a lesson."]
        ],
        dark: [
          ["piett", "Lothal is the Remnant’s again, my lord."],
          ["vader", "Thrawn will take the credit. Let him."]
        ]
      }
    }
  }
};
