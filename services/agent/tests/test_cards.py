import unittest
from tidyai_agent.cards import parse_cards_payload, topic_key


class TopicKeyTests(unittest.TestCase):
    def test_normalizes(self):
        self.assertEqual(topic_key("  Torque!! "), "torque")


class ParseTests(unittest.TestCase):
    def test_reads_cards(self):
        cards = parse_cards_payload(
            '{"cards":[{"topic":"Torque","front":"What is torque?","back":"r x F"},'
            '{"topic":"","front":"","back":"y"}]}'
        )
        self.assertEqual(len(cards), 1)
        self.assertEqual(cards[0]["topicKey"], "torque")


if __name__ == "__main__":
    unittest.main()
